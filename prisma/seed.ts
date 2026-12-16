import "dotenv/config";
import { PrismaClient, Role, VerificationStatus, RoomPeriod, AvailabilityStatus, ListingSource } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding CampusNest UPSA Hostels, Rooms, and Persona Accounts...");

  // 1. Create Persona Accounts (Agent, Hostel Manager, Admin)
  const agent = await prisma.user.upsert({
    where: { phone: "+233240001122" },
    update: { isVerifiedAgent: true },
    create: {
      phone: "+233240001122",
      role: Role.AGENT,
      isVerifiedAgent: true,
      fullName: "Kofi Mensah (UPSA Campus Agent)",
    },
  });

  const manager = await prisma.user.upsert({
    where: { phone: "+233241112233" },
    update: {},
    create: {
      phone: "+233241112233",
      role: Role.HOSTEL_MANAGER,
      fullName: "Kwame Boateng (Hostel Manager)",
    },
  });

  await prisma.user.upsert({
    where: { phone: "+233200000001" },
    update: {},
    create: {
      phone: "+233200000001",
      role: Role.ADMIN,
      fullName: "CampusNest Quality Admin",
    },
  });

  // 2. 11 Verified Hostels around UPSA (Accra / Madina / Legon East)
  const hostelsData = [
    {
      name: "Evandy Hostel (UPSA Annex)",
      slug: "evandy-hostel-upsa",
      addressDescription: "Opposite UPSA main entrance, Legon East",
      campusVicinity: "UPSA",
      latitude: 5.6521,
      longitude: -0.1685,
      verificationStatus: VerificationStatus.VERIFIED,
      coverImage: "/images/hostels/photo-1555854877-bab0e564b8d5.jpg",
      createdById: agent.id,
      claimedById: manager.id,
      rooms: [
        {
          roomType: "1-in-a-room (Executive)",
          price: 8500,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 1,
          availableBeds: 0,
          genderPreference: "any",
          amenities: ["AC", "Self-Contained", "Water Flow 24/7", "Study Desk", "Balcony"],
          photos: [
            "/images/hostels/photo-1522771739844-6a9f6d5f14af.jpg",
            "/images/hostels/photo-1595526114035-0d45ed16cfbf.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
        {
          roomType: "2-in-a-room (Standard)",
          price: 5200,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 2,
          genderPreference: "mixed",
          amenities: ["Self-Contained", "Fan", "Wardrobe", "Study Desk"],
          photos: [
            "/images/hostels/photo-1505693416388-ac5ce068fe85.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
      ],
    },
    {
      name: "Premier Hostel (Agbogba Junction)",
      slug: "premier-hostel-agbogba",
      addressDescription: "3 mins walk from UPSA, near Shell Station",
      campusVicinity: "UPSA",
      latitude: 5.6565,
      longitude: -0.1698,
      verificationStatus: VerificationStatus.VERIFIED,
      coverImage: "/images/hostels/photo-1560448204-e02f11c3d0e2.jpg",
      createdById: agent.id,
      claimedById: manager.id,
      rooms: [
        {
          roomType: "2-in-a-room",
          price: 4800,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 2,
          availableBeds: 0,
          genderPreference: "female",
          amenities: ["Self-Contained", "Security Guard", "Backup Water Tank", "Tiled Floors"],
          photos: [
            "/images/hostels/photo-1586023492125-27b2c045efd7.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
        {
          roomType: "3-in-a-room (Budget)",
          price: 3200,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 3,
          genderPreference: "male",
          amenities: ["Shared Washroom", "Ceiling Fan", "Reading Table"],
          photos: [
            "/images/hostels/photo-1598928506311-c55ded91a20c.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
      ],
    },
    {
      name: "Masada Modern Hostel",
      slug: "masada-modern-hostel",
      addressDescription: "Madina New Road, 5 mins shuttle to UPSA",
      campusVicinity: "UPSA",
      latitude: 5.6601,
      longitude: -0.165,
      verificationStatus: VerificationStatus.VERIFIED,
      coverImage: "/images/hostels/photo-1590490360182-c33d57733427.jpg",
      createdById: agent.id,
      rooms: [
        {
          roomType: "1-in-a-room (Self-Contained)",
          price: 6800,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 1,
          availableBeds: 0,
          genderPreference: "any",
          amenities: ["AC", "Private Kitchenette", "Water Heater", "CCTV Security"],
          photos: [
            "/images/hostels/photo-1502672260266-1c1ef2d93688.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
      ],
    },
    {
      name: "Platinum Hostel (UPSA Back Gate)",
      slug: "platinum-hostel-upsa",
      addressDescription: "Behind UPSA Auditorium, 4 mins walk",
      campusVicinity: "UPSA",
      latitude: 5.6538,
      longitude: -0.1672,
      verificationStatus: VerificationStatus.VERIFIED,
      coverImage: "/images/hostels/photo-1513694203232-719a280e022f.jpg",
      createdById: agent.id,
      rooms: [
        {
          roomType: "1-in-a-room (Deluxe)",
          price: 7800,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 1,
          availableBeds: 0,
          genderPreference: "any",
          amenities: ["AC", "WiFi", "Backup Generator", "Polytank Reserve", "CCTV"],
          photos: [
            "/images/hostels/photo-1540518614846-7eded433c457.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
        {
          roomType: "2-in-a-room (Executive)",
          price: 5400,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 2,
          genderPreference: "any",
          amenities: ["AC", "Self-Contained", "WiFi", "Porter 24/7"],
          photos: [
            "/images/hostels/photo-1560185007-cde436f6a4d0.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
      ],
    },
    {
      name: "Prestige Hostel (Legon East)",
      slug: "prestige-hostel-legon-east",
      addressDescription: "Legon East Road, 6 mins walk to UPSA Main Gate",
      campusVicinity: "UPSA",
      latitude: 5.6505,
      longitude: -0.1712,
      verificationStatus: VerificationStatus.VERIFIED,
      coverImage: "/images/hostels/photo-1522708323590-d24dbb6b0267.jpg",
      createdById: agent.id,
      rooms: [
        {
          roomType: "2-in-a-room (Self-Contained)",
          price: 5000,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 2,
          availableBeds: 0,
          genderPreference: "female",
          amenities: ["Self-Contained", "Biometric Gate", "Study Lounge", "Water Flow"],
          photos: [
            "/images/hostels/photo-1522708323590-d24dbb6b0267.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
        {
          roomType: "4-in-a-room (Standard)",
          price: 3400,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 4,
          genderPreference: "mixed",
          amenities: ["Ceiling Fan", "Shared Kitchen", "Backup Water", "Security"],
          photos: [
            "/images/hostels/photo-1555854877-bab0e564b8d5.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
      ],
    },
    {
      name: "TF Hostel (Hostel Junction)",
      slug: "tf-hostel-junction",
      addressDescription: "Legon East / UPSA Boundary, 8 mins walk",
      campusVicinity: "UPSA",
      latitude: 5.6492,
      longitude: -0.1725,
      verificationStatus: VerificationStatus.VERIFIED,
      coverImage: "/images/hostels/photo-1560185127-6ed189bf02f4.jpg",
      createdById: agent.id,
      rooms: [
        {
          roomType: "2-in-a-room",
          price: 4600,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 2,
          genderPreference: "any",
          amenities: ["Self-Contained", "WiFi", "Backup Generator", "Laundry"],
          photos: [
            "/images/hostels/photo-1560185127-6ed189bf02f4.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
        {
          roomType: "4-in-a-room (Value)",
          price: 2950,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 4,
          genderPreference: "male",
          amenities: ["Fan", "Study Desk", "24/7 Porter"],
          photos: [
            "/images/hostels/photo-1598928506311-c55ded91a20c.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
      ],
    },
    {
      name: "Crystal Rose Hostel",
      slug: "crystal-rose-madina",
      addressDescription: "Madina Estate, 4 mins shuttle from UPSA",
      campusVicinity: "UPSA",
      latitude: 5.6632,
      longitude: -0.1635,
      verificationStatus: VerificationStatus.VERIFIED,
      coverImage: "/images/hostels/photo-1505691938895-1758d7feb511.jpg",
      createdById: agent.id,
      rooms: [
        {
          roomType: "1-in-a-room (Self-Contained)",
          price: 6200,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 1,
          genderPreference: "female",
          amenities: ["AC", "Kitchenette", "Polytank", "Gated Security"],
          photos: [
            "/images/hostels/photo-1505691938895-1758d7feb511.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
        {
          roomType: "2-in-a-room",
          price: 4300,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 2,
          availableBeds: 0,
          genderPreference: "female",
          amenities: ["Self-Contained", "Fan", "Wardrobe", "Water Flow"],
          photos: [
            "/images/hostels/photo-1586023492125-27b2c045efd7.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
      ],
    },
    {
      name: "Bani Hall Annexe (UPSA)",
      slug: "bani-hall-annexe-upsa",
      addressDescription: "Legon Bypass, 7 mins walk to UPSA Library",
      campusVicinity: "UPSA",
      latitude: 5.6485,
      longitude: -0.1741,
      verificationStatus: VerificationStatus.VERIFIED,
      coverImage: "/images/hostels/photo-1512918728675-ed5a9ecdebfd.jpg",
      createdById: agent.id,
      rooms: [
        {
          roomType: "2-in-a-room (Balcony)",
          price: 5500,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 2,
          genderPreference: "any",
          amenities: ["AC", "Self-Contained", "Biometric Entry", "Backup Genset"],
          photos: [
            "/images/hostels/photo-1512918728675-ed5a9ecdebfd.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
      ],
    },
    {
      name: "Sunlodge Student Villa",
      slug: "sunlodge-student-villa",
      addressDescription: "Legon East Quiet Zone, 5 mins walk to UPSA",
      campusVicinity: "UPSA",
      latitude: 5.6548,
      longitude: -0.1661,
      verificationStatus: VerificationStatus.VERIFIED,
      coverImage: "/images/hostels/photo-1484154218962-a197022b5858.jpg",
      createdById: agent.id,
      rooms: [
        {
          roomType: "1-in-a-room (Studio)",
          price: 9200,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 1,
          availableBeds: 0,
          genderPreference: "any",
          amenities: ["AC", "Private Kitchen", "Fiber WiFi", "Smart TV", "24/7 Solar Backup"],
          photos: [
            "/images/hostels/photo-1484154218962-a197022b5858.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
      ],
    },
    {
      name: "Shalom Hostel (Main Gate)",
      slug: "shalom-hostel-main-gate",
      addressDescription: "2 mins walk opposite UPSA Main Gate",
      campusVicinity: "UPSA",
      latitude: 5.6519,
      longitude: -0.1691,
      verificationStatus: VerificationStatus.VERIFIED,
      coverImage: "/images/hostels/photo-1505693314120-0d443867891c.jpg",
      createdById: agent.id,
      rooms: [
        {
          roomType: "2-in-a-room",
          price: 4900,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 2,
          genderPreference: "any",
          amenities: ["Self-Contained", "Ceiling Fan", "Borehole Water", "Study Room"],
          photos: [
            "/images/hostels/photo-1505693314120-0d443867891c.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
        {
          roomType: "4-in-a-room (Economy)",
          price: 2800,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 4,
          genderPreference: "any",
          amenities: ["Fan", "Shared Washroom", "Security Guard"],
          photos: [
            "/images/hostels/photo-1598928506311-c55ded91a20c.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
      ],
    },
    {
      name: "Nana Adoma Hall",
      slug: "nana-adoma-hall-madina",
      addressDescription: "Madina Redco, 6 mins trotro/shuttle to UPSA",
      campusVicinity: "UPSA",
      latitude: 5.6645,
      longitude: -0.1618,
      verificationStatus: VerificationStatus.VERIFIED,
      coverImage: "/images/hostels/photo-1540518614846-7eded433c457.jpg",
      createdById: agent.id,
      rooms: [
        {
          roomType: "2-in-a-room (Standard)",
          price: 4100,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 2,
          availableBeds: 0,
          genderPreference: "female",
          amenities: ["Self-Contained", "CCTV", "Polytank", "Wardrobe"],
          photos: [
            "/images/hostels/photo-1540518614846-7eded433c457.jpg",
          ],
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
      ],
    },
  ];

  for (const h of hostelsData) {
    const { rooms, ...hostelFields } = h;
    const hostel = await prisma.hostel.upsert({
      where: { slug: h.slug },
      update: {
        verificationStatus: VerificationStatus.VERIFIED,
      },
      create: hostelFields,
    });

    const existingRoomsCount = await prisma.room.count({
      where: { hostelId: hostel.id },
    });

    if (existingRoomsCount === 0) {
      for (const r of rooms) {
        await prisma.room.create({
          data: {
            ...r,
            availableBeds: r.capacity,
            inspectedEcgMeter: true,
            inspectedWaterFlow: true,
            inspectedSecurity: true,
            inspectedAt: new Date(),
            hostelId: hostel.id,
          },
        });
      }
    }
  }

  const totalHostels = await prisma.hostel.count({
    where: { verificationStatus: VerificationStatus.VERIFIED },
  });
  const totalRooms = await prisma.room.count();

  // 3. Seed realistic pilot escrow bookings for Manager Ops if none exist yet
  const existingBookings = await prisma.booking.count();
  if (existingBookings === 0) {
    const evandy = await prisma.hostel.findUnique({
      where: { slug: "evandy-hostel-upsa" },
      include: { rooms: true },
    });
    if (evandy && evandy.rooms.length > 0) {
      await prisma.hostel.update({
        where: { id: evandy.id },
        data: {
          momoPayoutAccount: "024 111 2233 (MTN MoMo)",
          bankPayoutAccount: "GCB Bank Legon • ****8821",
        },
      });

      const reservedRoom = await prisma.room.create({
        data: {
          hostelId: evandy.id,
          roomType: "2-in-a-room (Annex 104)",
          price: 5200,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 2,
          availableBeds: 0,
          genderPreference: "female",
          amenities: ["Self-Contained", "Fan", "Study Desk", "Water Flow 24/7"],
          photos: ["/images/hostels/photo-1505693416388-ac5ce068fe85.jpg"],
          availabilityStatus: AvailabilityStatus.RESERVED,
          source: ListingSource.AGENT,
          agentId: agent.id,
        },
      });

      const takenRoom = await prisma.room.create({
        data: {
          hostelId: evandy.id,
          roomType: "1-in-a-room (Suite 208)",
          price: 8500,
          pricePeriod: RoomPeriod.YEAR,
          capacity: 1,
          availableBeds: 0,
          genderPreference: "any",
          amenities: ["AC", "Self-Contained", "WiFi", "Study Desk"],
          photos: ["/images/hostels/photo-1522771739844-6a9f6d5f14af.jpg"],
          availabilityStatus: AvailabilityStatus.TAKEN,
          source: ListingSource.HOSTEL_MANAGER,
          agentId: manager.id,
        },
      });

      await prisma.booking.createMany({
        data: [
          {
            reference: "CN-UPSA-4821EV",
            porterPin: "4821-K",
            roomId: reservedRoom.id,
            hostelId: evandy.id,
            studentName: "Nana Yaa Mensah",
            studentPhone: "+233245550192",
            term: "full",
            rentAmount: 5200,
            scoutFee: 60,
            totalAmount: 5260,
            paymentMethod: "MTN MoMo",
            escrowStatus: "HELD_IN_ESCROW",
          },
          {
            reference: "CN-UPSA-7394EV",
            porterPin: "7394-K",
            roomId: takenRoom.id,
            hostelId: evandy.id,
            studentName: "Emmanuel Danquah",
            studentPhone: "+233207778811",
            term: "full",
            rentAmount: 8500,
            scoutFee: 60,
            totalAmount: 8560,
            paymentMethod: "Telecel Cash",
            escrowStatus: "CLEARED",
            keyHandedOverAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
          },
        ],
      });
    }
  }

  console.log(`✅ Seed completed! Verified Hostels: ${totalHostels} | Total Rooms: ${totalRooms}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
