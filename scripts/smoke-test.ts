import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const BASE_URL = process.env.SMOKE_BASE_URL || "http://127.0.0.1:3099";
const prisma = new PrismaClient();

// Unique smoke-test identities (cleaned up in finally)
const SMOKE_AGENT_PHONE = "+233599000101";
const SMOKE_MANAGER_PHONE = "+233599000102";
const SMOKE_ADMIN_PHONE = "+233599000103";
const SMOKE_STUDENT_PHONE = "+233599000104";
const SMOKE_UNVETTED_AGENT_PHONE = "+233599000105";
const SMOKE_HOSTEL_SLUG = "smoke-test-hostel-upsa-temp";

function toLocal(e164: string): string {
  return "0" + e164.replace(/^\+233/, "");
}

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  assert.ok(setCookie, "Expected Set-Cookie header on auth response");
  const match = setCookie.match(/campusnest_session=[^;]+/);
  assert.ok(match, "Expected campusnest_session cookie");
  return match[0];
}

async function timedFetch(reqPath: string, init?: RequestInit) {
  const start = performance.now();
  const res = await fetch(`${BASE_URL}${reqPath}`, init);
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

  let tempHostelId: string | null = null;
  let tempSeedRoomId: string | null = null;
  let tempRoomId: string | null = null;
  let tempBookingId: string | null = null;
  let tempBookingId2: string | null = null;
  let uploadedVideoUrl = "";

  try {
    // 0. Provision isolated smoke-test fixtures (no dependency on demo seed data)
    const [smokeAgent, smokeManager] = await Promise.all([
      prisma.user.upsert({
        where: { phone: SMOKE_AGENT_PHONE },
        update: { role: "AGENT", isVerifiedAgent: true },
        create: {
          phone: SMOKE_AGENT_PHONE,
          role: "AGENT",
          isVerifiedAgent: true,
          fullName: "Smoke Test Agent",
        },
      }),
      prisma.user.upsert({
        where: { phone: SMOKE_MANAGER_PHONE },
        update: { role: "HOSTEL_MANAGER" },
        create: {
          phone: SMOKE_MANAGER_PHONE,
          role: "HOSTEL_MANAGER",
          fullName: "Smoke Test Manager",
        },
      }),
      prisma.user.upsert({
        where: { phone: SMOKE_ADMIN_PHONE },
        update: { role: "ADMIN" },
        create: {
          phone: SMOKE_ADMIN_PHONE,
          role: "ADMIN",
          fullName: "Smoke Test Admin",
        },
      }),
    ]);

    const smokeHostel = await prisma.hostel.create({
      data: {
        name: "Smoke Test Hostel UPSA",
        slug: `${SMOKE_HOSTEL_SLUG}-${Date.now()}`,
        addressDescription: "Near UPSA Main Gate (Smoke Test)",
        campusVicinity: "UPSA",
        latitude: 5.6525,
        longitude: -0.1675,
        verificationStatus: "VERIFIED",
        createdById: smokeAgent.id,
        claimedById: smokeManager.id,
      },
    });
    tempHostelId = smokeHostel.id;

    const smokeSeedRoom = await prisma.room.create({
      data: {
        hostelId: smokeHostel.id,
        roomType: "2-in-a-room",
        price: 4200,
        pricePeriod: "YEAR",
        capacity: 2,
        availableBeds: 2,
        genderPreference: "any",
        amenities: ["WiFi", "Water supply"],
        photos: [],
        videos: [],
        availabilityStatus: "AVAILABLE",
        agentId: smokeAgent.id,
        source: "AGENT",
      },
    });
    tempSeedRoomId = smokeSeedRoom.id;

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
      [
        "/api/uploads/room-video/presign",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ extension: "mp4", size: 1024 }),
        },
      ],
    ];

    for (const [reqPath, init] of guardChecks) {
      const { res } = await timedFetch(reqPath, init);
      assert.equal(res.status, 401, `Expected 401 on unauthenticated ${reqPath}, got ${res.status}`);
    }
    console.log("  OK  All 8 unauthenticated route guards returned 401");

    // 3. Public rooms (with pagination) & room detail
    const { res: roomsRes, ms: roomsMs } = await timedFetch("/api/rooms?page=1&limit=10");
    assert.equal(roomsRes.status, 200);
    const roomsJson = await roomsRes.json();
    assert.ok(roomsJson.rooms.length > 0, "Expected at least 1 room in /api/rooms");
    assert.equal(roomsJson.page, 1, "Expected page=1 metadata");
    assert.equal(typeof roomsJson.totalCount, "number", "Expected totalCount metadata");
    assert.equal(typeof roomsJson.hasMore, "boolean", "Expected hasMore metadata");
    assert.ok(roomsMs < 2000, `/api/rooms took ${roomsMs}ms`);

    const sampleRoomId = roomsJson.rooms[0].id as string;
    const { res: detailRes } = await timedFetch(`/api/rooms/${sampleRoomId}`);
    assert.equal(detailRes.status, 200);
    console.log(`  OK  Public rooms (${roomsJson.rooms.length}/${roomsJson.totalCount}) & room detail (${roomsMs}ms)`);

    // 4. Agent checks video presign, uploads a room video, then creates & bumps a temp room
    const agentCookie = await loginAs(toLocal(SMOKE_AGENT_PHONE), "AGENT");

    const presignRes = await fetch(`${BASE_URL}/api/uploads/room-video/presign`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: agentCookie },
      body: JSON.stringify({ extension: "mp4", size: 1024 }),
    });
    assert.equal(presignRes.status, 200, "Video presign should succeed");
    const presignJson = await presignRes.json();
    assert.ok(presignJson.mode === "proxy" || presignJson.mode === "presigned");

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
    uploadedVideoUrl = uploadVideoJson.url as string;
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
        hostelId: smokeHostel.id,
        roomType: "Smoke Room",
        price: -50,
      }),
    });
    assert.equal(badCreate.status, 400, "Negative price should return 400");

    const createRes = await fetch(`${BASE_URL}/api/agent/listings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: agentCookie },
      body: JSON.stringify({
        hostelId: smokeHostel.id,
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
    tempRoomId = createdJson.room.id as string;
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
    const unvettedCookie = await loginAs(toLocal(SMOKE_UNVETTED_AGENT_PHONE), "AGENT");
    const hijackAttempt = await fetch(`${BASE_URL}/api/agent/listings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: unvettedCookie },
      body: JSON.stringify({
        hostelId: smokeHostel.id,
        roomType: "Unauthorized Room",
        price: 3000,
      }),
    });
    assert.equal(hijackAttempt.status, 403, "Unvetted agent must not list into verified hostels");
    console.log("  OK  Agent video presign + upload + range serve + create + bump + vetting guard");

    // 5. Student checks out 1 bed in 2-bed temp room -> Booking persisted & 1 bed remains AVAILABLE
    const studentCookie = await loginAs(toLocal(SMOKE_STUDENT_PHONE), "STUDENT");
    const checkoutRes = await fetch(`${BASE_URL}/api/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: JSON.stringify({
        roomId: tempRoomId,
        phone: toLocal(SMOKE_STUDENT_PHONE),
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

    // 2nd student books the 2nd bed -> room full -> bump MUST return 409 (no double-booking)
    const checkoutRes2 = await fetch(`${BASE_URL}/api/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: JSON.stringify({
        roomId: tempRoomId,
        phone: toLocal(SMOKE_STUDENT_PHONE),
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

    const fullBumpRes = await fetch(`${BASE_URL}/api/agent/listings/${tempRoomId}/bump`, {
      method: "POST",
      headers: { Cookie: agentCookie },
    });
    assert.equal(fullBumpRes.status, 409, "Bumping a fully booked room must return 409");

    // Student requests refund on 2nd booking -> Admin approves -> bed restored
    const refundReqRes = await fetch(`${BASE_URL}/api/checkout/${encodeURIComponent(ref2)}/refund`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: JSON.stringify({ reason: "Tap water pressure did not match audit" }),
    });
    assert.equal(refundReqRes.status, 200, "Student refund request should succeed");

    const adminCookie = await loginAs(toLocal(SMOKE_ADMIN_PHONE), "AGENT");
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
    console.log("  OK  Student checkout + full-room bump guard + refund bed restore + /api/bookings/me");

    // 6. Manager looks up by REFERENCE only (PIN oracle closed), tests wrong-PIN rejection + lockout + release
    const managerCookie = await loginAs(toLocal(SMOKE_MANAGER_PHONE), "HOSTEL_MANAGER");

    const pinOracleRes = await fetch(`${BASE_URL}/api/manager/overview`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: managerCookie },
      body: JSON.stringify({ action: "verify_pin", query: porterPin }),
    });
    assert.equal(pinOracleRes.status, 200);
    const pinOracleJson = await pinOracleRes.json();
    assert.equal(pinOracleJson.found, false, "verify_pin must not look up by secret Porter PIN");

    const verifyRefRes = await fetch(`${BASE_URL}/api/manager/overview`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: managerCookie },
      body: JSON.stringify({ action: "verify_pin", query: reference }),
    });
    assert.equal(verifyRefRes.status, 200);
    const verifyRefJson = await verifyRefRes.json();
    assert.equal(verifyRefJson.found, true, "Manager verify_pin should find the booking by reference");
    assert.notEqual(
      verifyRefJson.booking.porterPin,
      porterPin,
      "Manager API must mask plaintext Porter PIN"
    );

    // 5 wrong Porter PIN attempts trigger 429 lockout
    for (let attempt = 1; attempt <= 4; attempt++) {
      const badRes = await fetch(`${BASE_URL}/api/manager/overview`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: managerCookie },
        body: JSON.stringify({
          action: "release_escrow",
          bookingId,
          porterPin: "0000-X",
        }),
      });
      assert.equal(badRes.status, 403, `Wrong Porter PIN attempt ${attempt} must return 403`);
    }
    const lockoutRes = await fetch(`${BASE_URL}/api/manager/overview`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: managerCookie },
      body: JSON.stringify({
        action: "release_escrow",
        bookingId,
        porterPin: "0000-X",
      }),
    });
    assert.equal(lockoutRes.status, 429, "5th wrong Porter PIN attempt must trigger 429 lockout");

    // Clear lockout in DB directly so smoke test can complete successful release
    await prisma.booking.update({
      where: { id: bookingId },
      data: { pinFailedAttempts: 0, pinLockedUntil: null },
    });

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
    console.log("  OK  Manager ref-only lookup + PIN oracle closed + 5-try lockout + key handoff + soft-archive");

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
    // Clean up all temporary smoke-test rows so DB remains pristine
    const bookingIds = [tempBookingId, tempBookingId2].filter((x): x is string => Boolean(x));
    if (bookingIds.length > 0) {
      await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
    }
    const roomIds = [tempRoomId, tempSeedRoomId].filter((x): x is string => Boolean(x));
    if (roomIds.length > 0) {
      await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
    }
    if (tempHostelId) {
      await prisma.hostel.deleteMany({ where: { id: tempHostelId } });
    }
    if (uploadedVideoUrl.startsWith("/api/uploads/")) {
      const uploadedName = path.basename(uploadedVideoUrl);
      await fs
        .unlink(path.join(process.cwd(), "uploads", "rooms", uploadedName))
        .catch(() => {});
    }
    const smokePhones = [
      SMOKE_AGENT_PHONE,
      SMOKE_MANAGER_PHONE,
      SMOKE_ADMIN_PHONE,
      SMOKE_STUDENT_PHONE,
      SMOKE_UNVETTED_AGENT_PHONE,
    ];
    await prisma.otpVerification.deleteMany({ where: { phone: { in: smokePhones } } });
    await prisma.user.deleteMany({ where: { phone: { in: smokePhones } } });
    await prisma.$disconnect();
  }

  console.log("✅ All CampusNest smoke tests passed!");
}

main().catch(async (err) => {
  console.error("❌ Smoke test failed:", err);
  await prisma.$disconnect();
  process.exit(1);
});
