import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const BASE_URL = process.env.SMOKE_BASE_URL || "http://127.0.0.1:3099";
const prisma = new PrismaClient();

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  assert.ok(setCookie, "Expected Set-Cookie header on auth response");
  const match = setCookie.match(/campusnest_session=[^;]+/);
  assert.ok(match, "Expected campusnest_session cookie");
  return match[0];
}

async function timedFetch(path: string, init?: RequestInit) {
  const start = performance.now();
  const res = await fetch(`${BASE_URL}${path}`, init);
  const ms = Math.round(performance.now() - start);
  return { res, ms };
}

async function loginAs(
  phone: string,
  role: "STUDENT" | "AGENT" | "HOSTEL_MANAGER"
): Promise<string> {
  const sendRes = await fetch(`${BASE_URL}/api/auth/send-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone }),
  });
  assert.equal(sendRes.status, 200, `send-otp failed for ${phone}`);

  const verifyRes = await fetch(`${BASE_URL}/api/auth/verify-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone, code: "1234", role }),
  });
  assert.equal(verifyRes.status, 200, `verify-otp failed for ${phone}`);
  return extractSessionCookie(verifyRes);
}

async function main() {
  console.log(`Running CampusNest smoke suite against ${BASE_URL}...`);

  // 1. Static & SSR pages + PWA manifest/icons
  for (const route of [
    "/",
    "/login",
    "/bookings",
    "/dashboard",
    "/manager",
    "/admin",
    "/manifest.json",
    "/icons/icon-192.png",
  ]) {
    const { res, ms } = await timedFetch(route);
    assert.equal(res.status, 200, `Expected 200 on ${route}, got ${res.status}`);
    assert.ok(ms < 2000, `Route ${route} took ${ms}ms (>2000ms budget)`);
    console.log(`  OK  GET ${route} (${res.status}, ${ms}ms)`);
  }

  // 2. Security guards (unauthenticated must be rejected)
  const guardChecks: Array<[string, RequestInit?]> = [
    ["/api/admin/hostels"],
    [
      "/api/admin/hostels/00000000-0000-0000-0000-000000000000/verify",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verificationStatus: "VERIFIED" }),
      },
    ],
    [
      "/api/checkout",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: "00000000-0000-0000-0000-000000000000",
          phone: "0241234567",
          paymentMethod: "mtn",
        }),
      },
    ],
    ["/api/bookings/me"],
    ["/api/hostels"],
    ["/api/uploads/room-photo", { method: "POST" }],
    ["/api/uploads/room-video", { method: "POST" }],
  ];

  for (const [path, init] of guardChecks) {
    const { res } = await timedFetch(path, init);
    assert.equal(res.status, 401, `Expected 401 on unauthenticated ${path}, got ${res.status}`);
  }
  console.log("  OK  All 7 unauthenticated route guards returned 401");

  // 3. Public rooms (with pagination) & room detail
  const { res: roomsRes, ms: roomsMs } = await timedFetch("/api/rooms?page=1&limit=10");
  assert.equal(roomsRes.status, 200);
  const roomsJson = await roomsRes.json();
  assert.ok(roomsJson.rooms.length > 0, "Expected seeded rooms in /api/rooms");
  assert.equal(roomsJson.page, 1, "Expected page=1 metadata");
  assert.equal(typeof roomsJson.totalCount, "number", "Expected totalCount metadata");
  assert.equal(typeof roomsJson.hasMore, "boolean", "Expected hasMore metadata");
  assert.ok(roomsMs < 2000, `/api/rooms took ${roomsMs}ms`);

  const sampleRoomId = roomsJson.rooms[0].id as string;
  const { res: detailRes } = await timedFetch(`/api/rooms/${sampleRoomId}`);
  assert.equal(detailRes.status, 200);
  console.log(`  OK  Public rooms (${roomsJson.rooms.length}/${roomsJson.totalCount}) & room detail (${roomsMs}ms)`);

  // 4. Agent uploads a room video, then creates & bumps a temporary room
  const agentCookie = await loginAs("0240001122", "AGENT");
  const evandy = await prisma.hostel.findUnique({
    where: { slug: "evandy-hostel-upsa" },
    select: { id: true },
  });
  assert.ok(evandy, "Seeded Evandy Hostel must exist");

  // Upload a minimal valid MP4 ftyp header via /api/uploads/room-video
  const mp4Header = Buffer.from([
    0x00, 0x00, 0x00, 0x10, // box size = 16
    0x66, 0x74, 0x79, 0x70, // "ftyp"
    0x69, 0x73, 0x6f, 0x6d, // "isom"
    0x00, 0x00, 0x02, 0x00, // minor version
  ]);
  const videoForm = new FormData();
  videoForm.append(
    "file",
    new File([mp4Header], "walkthrough.mp4", { type: "video/mp4" })
  );
  const uploadVideoRes = await fetch(`${BASE_URL}/api/uploads/room-video`, {
    method: "POST",
    headers: { Cookie: agentCookie },
    body: videoForm,
  });
  assert.equal(uploadVideoRes.status, 200, "Room video upload should succeed");
  const uploadVideoJson = await uploadVideoRes.json();
  assert.equal(uploadVideoJson.success, true);
  assert.equal(uploadVideoJson.format, "mp4");
  const uploadedVideoUrl = uploadVideoJson.url as string;
  assert.ok(uploadedVideoUrl.endsWith(".mp4"), "Expected .mp4 uploaded URL");

  // Verify serving + streamed Range request on /api/uploads/[filename]
  const rangeRes = await fetch(`${BASE_URL}${uploadedVideoUrl}`, {
    headers: { Range: "bytes=0-7" },
  });
  assert.equal(rangeRes.status, 206, "Expected 206 Partial Content for Range request");
  assert.equal(rangeRes.headers.get("content-type"), "video/mp4");
  assert.equal(rangeRes.headers.get("content-range"), "bytes 0-7/16");
  const rangeBuf = Buffer.from(await rangeRes.arrayBuffer());
  assert.deepEqual(rangeBuf, mp4Header.subarray(0, 8), "Streamed Range bytes should match slice");

  // Validation test: negative price must fail with 400
  const badCreate = await fetch(`${BASE_URL}/api/agent/listings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: agentCookie },
    body: JSON.stringify({
      hostelId: evandy.id,
      roomType: "Smoke Room",
      price: -50,
    }),
  });
  assert.equal(badCreate.status, 400, "Negative price should return 400");

  const createRes = await fetch(`${BASE_URL}/api/agent/listings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: agentCookie },
    body: JSON.stringify({
      hostelId: evandy.id,
      roomType: "Smoke Test Suite",
      price: 4500,
      pricePeriod: "YEAR",
      capacity: 2,
      genderPreference: "any",
      amenities: ["AC", "WiFi"],
      photos: [],
      videos: [uploadedVideoUrl],
    }),
  });
  assert.equal(createRes.status, 200, "Agent room creation should succeed");
  const createdJson = await createRes.json();
  const tempRoomId = createdJson.room.id as string;
  assert.equal(createdJson.room.availableBeds, 2, "Room should start with availableBeds = capacity");
  assert.deepEqual(createdJson.room.videos, [uploadedVideoUrl]);

  const bumpRes = await fetch(`${BASE_URL}/api/agent/listings/${tempRoomId}/bump`, {
    method: "POST",
    headers: { Cookie: agentCookie },
  });
  assert.equal(bumpRes.status, 200, "Agent bump should succeed");

  // Full room PATCH edit + DB-backed inspection flags check
  const patchRes = await fetch(`${BASE_URL}/api/agent/listings/${tempRoomId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: agentCookie },
    body: JSON.stringify({
      price: 4600,
      inspectedEcgMeter: true,
      inspectedWaterFlow: true,
      inspectedSecurity: true,
      inspectionNotes: "Smoke verified ECG, water & gate",
    }),
  });
  assert.equal(patchRes.status, 200, "Full room PATCH should succeed");
  const patchJson = await patchRes.json();
  assert.equal(patchJson.room.price, 4600);
  assert.equal(patchJson.room.inspectedEcgMeter, true);
  assert.equal(patchJson.room.inspectedWaterFlow, true);
  assert.equal(patchJson.room.inspectedSecurity, true);

  const editedDetailRes = await fetch(`${BASE_URL}/api/rooms/${tempRoomId}`);
  assert.equal(editedDetailRes.status, 200);
  const editedDetailJson = await editedDetailRes.json();
  assert.equal(editedDetailJson.room.inspectedEcgMeter, true);
  assert.equal(
    editedDetailJson.room.inspectionNotes,
    "Smoke verified ECG, water & gate"
  );

  // Security check: unvetted brand-new AGENT cannot publish into existing VERIFIED hostel
  const unvettedPhone = "+233248887766";
  const unvettedCookie = await loginAs("0248887766", "AGENT");
  const hijackAttempt = await fetch(`${BASE_URL}/api/agent/listings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: unvettedCookie },
    body: JSON.stringify({
      hostelId: evandy.id,
      roomType: "Unauthorized Room",
      price: 3000,
    }),
  });
  assert.equal(hijackAttempt.status, 403, "Unvetted agent must not list into verified hostels");
  await prisma.user.deleteMany({ where: { phone: unvettedPhone } });
  console.log("  OK  Agent video upload + range serve + create + validation + bump + vetting guard");

  let tempBookingId: string | null = null;
  let tempBookingId2: string | null = null;
  const testStudentPhone = "+233249998877";

  try {
    // 5. Student checks out 1 bed in 2-bed temp room -> Booking persisted & 1 bed remains AVAILABLE
    const studentCookie = await loginAs("0249998877", "STUDENT");
    const checkoutRes = await fetch(`${BASE_URL}/api/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: JSON.stringify({
        roomId: tempRoomId,
        phone: "0249998877",
        studentName: "Smoke Test Student",
        paymentMethod: "mtn",
        term: "full",
      }),
    });
    assert.equal(checkoutRes.status, 200, "Checkout should succeed");
    const checkoutJson = await checkoutRes.json();
    const { reference, porterPin, id: bookingId } = checkoutJson.escrowPass;
    tempBookingId = bookingId;

    const afterOneBed = await prisma.room.findUnique({
      where: { id: tempRoomId },
      select: { availableBeds: true, availabilityStatus: true },
    });
    assert.equal(afterOneBed?.availableBeds, 1, "1 bed should remain after 1st booking");
    assert.equal(afterOneBed?.availabilityStatus, "AVAILABLE", "Shared room stays AVAILABLE while beds remain");

    // 2nd student books the 2nd bed, then requests a refund -> Admin approves -> bed restored
    const checkoutRes2 = await fetch(`${BASE_URL}/api/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: JSON.stringify({
        roomId: tempRoomId,
        phone: "0249998877",
        studentName: "Smoke Test Student 2",
        paymentMethod: "mtn",
        term: "full",
      }),
    });
    assert.equal(checkoutRes2.status, 200, "2nd bed checkout should succeed");
    const checkoutJson2 = await checkoutRes2.json();
    const ref2 = checkoutJson2.escrowPass.reference as string;
    tempBookingId2 = checkoutJson2.escrowPass.id as string;

    const afterTwoBeds = await prisma.room.findUnique({
      where: { id: tempRoomId },
      select: { availableBeds: true, availabilityStatus: true },
    });
    assert.equal(afterTwoBeds?.availableBeds, 0);
    assert.equal(afterTwoBeds?.availabilityStatus, "RESERVED", "Room locks to RESERVED at 0 beds");

    const refundReqRes = await fetch(`${BASE_URL}/api/checkout/${encodeURIComponent(ref2)}/refund`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: JSON.stringify({ reason: "Tap water pressure did not match audit" }),
    });
    assert.equal(refundReqRes.status, 200, "Student refund request should succeed");

    const adminCookie = await loginAs("0200000001", "AGENT");
    const approveRefundRes = await fetch(`${BASE_URL}/api/admin/refunds`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ bookingId: tempBookingId2, decision: "APPROVE" }),
    });
    assert.equal(approveRefundRes.status, 200, "Admin refund approval should succeed");
    const approveRefundJson = await approveRefundRes.json();
    assert.equal(approveRefundJson.booking.escrowStatus, "REFUNDED");

    const afterRefundRoom = await prisma.room.findUnique({
      where: { id: tempRoomId },
      select: { availableBeds: true, availabilityStatus: true },
    });
    assert.equal(afterRefundRoom?.availableBeds, 1, "Refund should restore 1 bed");
    assert.equal(afterRefundRoom?.availabilityStatus, "AVAILABLE", "Room should reopen after refund");

    const passRes = await fetch(`${BASE_URL}/api/checkout/${encodeURIComponent(reference)}`, {
      headers: { Cookie: studentCookie },
    });
    assert.equal(passRes.status, 200, "Pass fetch by reference should succeed");

    const myBookingsRes = await fetch(`${BASE_URL}/api/bookings/me`, {
      headers: { Cookie: studentCookie },
    });
    assert.equal(myBookingsRes.status, 200);
    const myBookingsJson = await myBookingsRes.json();
    assert.ok(
      myBookingsJson.bookings.some((b: { reference: string }) => b.reference === reference),
      "New booking should appear in /api/bookings/me"
    );
    console.log("  OK  Student checkout + DB pass persistence + /api/bookings/me");

    // 6. Manager verifies Porter PIN & releases escrow
    const managerCookie = await loginAs("0241112233", "HOSTEL_MANAGER");
    const verifyPinRes = await fetch(`${BASE_URL}/api/manager/overview`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: managerCookie },
      body: JSON.stringify({ action: "verify_pin", query: porterPin }),
    });
    assert.equal(verifyPinRes.status, 200);
    const verifyPinJson = await verifyPinRes.json();
    assert.equal(verifyPinJson.found, true, "Manager verify_pin should find the booking");
    assert.notEqual(
      verifyPinJson.booking.porterPin,
      porterPin,
      "Manager API must mask plaintext Porter PIN"
    );

    // Negative check: wrong Porter PIN must fail with 403
    const badReleaseRes = await fetch(`${BASE_URL}/api/manager/overview`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: managerCookie },
      body: JSON.stringify({
        action: "release_escrow",
        bookingId,
        porterPin: "0000-X",
      }),
    });
    assert.equal(badReleaseRes.status, 403, "Wrong Porter PIN must return 403");

    const releaseRes = await fetch(`${BASE_URL}/api/manager/overview`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: managerCookie },
      body: JSON.stringify({
        action: "release_escrow",
        bookingId,
        porterPin,
      }),
    });
    assert.equal(releaseRes.status, 200, "Manager release_escrow should succeed");
    const releaseJson = await releaseRes.json();
    assert.equal(releaseJson.booking.escrowStatus, "CLEARED");

    // Soft-archive check: deleting a room with an existing booking archives it without destroying the booking
    const deleteArchivedRes = await fetch(`${BASE_URL}/api/agent/listings/${tempRoomId}`, {
      method: "DELETE",
      headers: { Cookie: agentCookie },
    });
    assert.equal(deleteArchivedRes.status, 200, "DELETE on booked room should soft-archive");
    const deleteArchivedJson = await deleteArchivedRes.json();
    assert.equal(deleteArchivedJson.archived, true);
    const preservedBooking = await prisma.booking.findUnique({ where: { id: bookingId } });
    assert.ok(preservedBooking, "Booking ledger row must survive room deletion");
    console.log("  OK  Manager Porter PIN verify + wrong-PIN rejection + key handoff + soft-archive");

    // 7. Admin console authenticated checks
    const [adminHostelsRes, adminClaimsRes, adminAgentsRes, adminRefundsRes] = await Promise.all([
      fetch(`${BASE_URL}/api/admin/hostels`, { headers: { Cookie: adminCookie } }),
      fetch(`${BASE_URL}/api/admin/claims`, { headers: { Cookie: adminCookie } }),
      fetch(`${BASE_URL}/api/admin/agents`, { headers: { Cookie: adminCookie } }),
      fetch(`${BASE_URL}/api/admin/refunds`, { headers: { Cookie: adminCookie } }),
    ]);
    assert.equal(adminHostelsRes.status, 200);
    assert.equal(adminClaimsRes.status, 200);
    assert.equal(adminAgentsRes.status, 200);
    assert.equal(adminRefundsRes.status, 200);
    console.log("  OK  Admin hostels, claims, agents & refunds endpoints");
  } finally {
    // Clean up temporary smoke-test rows so DB remains pristine
    if (tempBookingId || tempBookingId2) {
      await prisma.booking.deleteMany({
        where: { id: { in: [tempBookingId, tempBookingId2].filter((x): x is string => Boolean(x)) } },
      });
    }
    await prisma.room.deleteMany({ where: { id: tempRoomId } });
    if (uploadedVideoUrl.startsWith("/api/uploads/")) {
      const uploadedName = path.basename(uploadedVideoUrl);
      await fs
        .unlink(path.join(process.cwd(), "uploads", "rooms", uploadedName))
        .catch(() => {});
    }
    await prisma.user.deleteMany({ where: { phone: testStudentPhone } });
    await prisma.otpVerification.deleteMany({
      where: {
        phone: {
          in: [
            "+233240001122",
            "+233241112233",
            "+233200000001",
            "+233248887766",
            testStudentPhone,
          ],
        },
      },
    });
    await prisma.$disconnect();
  }

  console.log("✅ All CampusNest smoke tests passed!");
}

main().catch(async (err) => {
  console.error("❌ Smoke test failed:", err);
  await prisma.$disconnect();
  process.exit(1);
});
