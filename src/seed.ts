import { connectDB, servicesCollection, usersCollection } from "./config/db.js";
import { env } from "./config/env.js";
import { auth } from "./lib/auth.js";

const SAMPLE_SERVICES = [
  {
    vendorId: "seed-vendor-1",
    vendorName: "Claire Moreau",
    vendorBusinessName: "Atelier Lumiere Studio",
    vendorPlan: "premium",
    serviceName: "Editorial Film & Digital Wedding Coverage",
    category: "Photography & Videography",
    description:
      "Full-day documentary and editorial portrait photography blending medium-format film with natural digital tones. Includes pre-wedding consultation, two lead photographers, and an heirloom online gallery delivered within four weeks.",
    price: 3800,
    location: "Dhaka",
    images: [
      "https://images.pexels.com/photos/39352739/pexels-photo-39352739.jpeg?auto=compress&cs=tinysrgb&w=1200",
      "https://images.pexels.com/photos/19950472/pexels-photo-19950472.jpeg?auto=compress&cs=tinysrgb&w=1200",
    ],
    status: "approved",
    isActive: true,
    createdAt: new Date(),
  },
  {
    vendorId: "seed-vendor-2",
    vendorName: "Julian Vance",
    vendorBusinessName: "Orangerie & Courtyard Estates",
    vendorPlan: "premium",
    serviceName: "Garden Pavilion & Courtyard Reception Estate",
    category: "Wedding Venues",
    description:
      "An airy botanical courtyard surrounded by manicured boxwood hedges, limestone terraces, and warm bistro lighting for up to 350 guests. Includes bridal suite access, acoustic setup, and dedicated estate coordinator.",
    price: 6500,
    location: "Chattogram",
    images: [
      "https://images.pexels.com/photos/12954015/pexels-photo-12954015.jpeg?auto=compress&cs=tinysrgb&w=1200",
      "https://images.pexels.com/photos/37828118/pexels-photo-37828118.jpeg?auto=compress&cs=tinysrgb&w=1200",
    ],
    status: "approved",
    isActive: true,
    createdAt: new Date(),
  },
  {
    vendorId: "seed-vendor-3",
    vendorName: "Elena Rostova",
    vendorBusinessName: "Maison Botanique",
    vendorPlan: "premium",
    serviceName: "Bespoke Floral Arch & Tablescape Styling",
    category: "Decoration & Florist",
    description:
      "Seasonal garden roses, ranunculus, eucalyptus, and hand-dyed silk ribbons tailored to your ceremony arch, bridal bouquet, and long banquet tablescapes with taper candles.",
    price: 2400,
    location: "Dhaka",
    images: [
      "https://images.pexels.com/photos/10838755/pexels-photo-10838755.jpeg?auto=compress&cs=tinysrgb&w=1200",
    ],
    status: "approved",
    isActive: true,
    createdAt: new Date(),
  },
  {
    vendorId: "seed-vendor-4",
    vendorName: "Henrik Lindqvist",
    vendorBusinessName: "Saffron & Ivory Culinary",
    vendorPlan: "free",
    serviceName: "Four-Course Plated Banquet & Tiered Cake",
    category: "Catering Services",
    description:
      "Bespoke multi-course reception dining crafted from locally sourced ingredients, paired with an artisanal three-tier buttercream wedding cake accented with fresh blooms.",
    price: 4200,
    location: "Sylhet",
    images: [
      "https://images.pexels.com/photos/29051739/pexels-photo-29051739.jpeg?auto=compress&cs=tinysrgb&w=1200",
      "https://images.pexels.com/photos/11712500/pexels-photo-11712500.jpeg?auto=compress&cs=tinysrgb&w=1200",
    ],
    status: "approved",
    isActive: true,
    createdAt: new Date(),
  },
  {
    vendorId: "seed-vendor-5",
    vendorName: "Nadia Karim",
    vendorBusinessName: "Velvet Veil Artistry",
    vendorPlan: "free",
    serviceName: "Luminous Bridal Makeup & Hair Atelier",
    category: "Makeup & Styling",
    description:
      "Skin-first bridal makeup and timeless sculptural updo styling designed to stay radiant from morning vows through late-evening reception. Includes full trial session.",
    price: 850,
    location: "Dhaka",
    images: [
      "https://images.pexels.com/photos/38707938/pexels-photo-38707938.jpeg?auto=compress&cs=tinysrgb&w=1200",
    ],
    status: "approved",
    isActive: true,
    createdAt: new Date(),
  },
  {
    vendorId: "seed-vendor-6",
    vendorName: "Aurelia Couture",
    vendorBusinessName: "Atelier Aurelia Bridal",
    vendorPlan: "premium",
    serviceName: "Custom Lace Bridal Gown & Veil Fitting",
    category: "Wedding Fashion",
    description:
      "Hand-embroidered silk organza and French lace bridal gowns tailored across three private fittings, paired with cathedral-length tulle veils and coordinated groom suiting.",
    price: 2900,
    location: "Rajshahi",
    images: [
      "https://images.pexels.com/photos/9278313/pexels-photo-9278313.jpeg?auto=compress&cs=tinysrgb&w=1200",
      "https://images.pexels.com/photos/14358523/pexels-photo-14358523.jpeg?auto=compress&cs=tinysrgb&w=1200",
    ],
    status: "approved",
    isActive: true,
    createdAt: new Date(),
  },
];

async function runSeed() {
  await connectDB();

  const existingAdmin = await usersCollection().findOne({
    email: env.ADMIN_EMAIL,
  });

  if (!existingAdmin) {
    await auth.api.signUpEmail({
      body: {
        name: "WedPlan Admin",
        email: env.ADMIN_EMAIL,
        password: env.ADMIN_PASSWORD,
      },
    });
    await usersCollection().updateOne(
      { email: env.ADMIN_EMAIL },
      { $set: { role: "admin", isBlocked: false } }
    );
    console.log(`Seeded admin account: ${env.ADMIN_EMAIL}`);
  } else {
    await usersCollection().updateOne(
      { email: env.ADMIN_EMAIL },
      { $set: { role: "admin" } }
    );
    console.log(`Admin account already exists: ${env.ADMIN_EMAIL}`);
  }

  const serviceCount = await servicesCollection().countDocuments({});
  if (serviceCount === 0) {
    await servicesCollection().insertMany(SAMPLE_SERVICES);
    console.log(`Seeded ${SAMPLE_SERVICES.length} approved wedding services.`);
  } else {
    console.log(`Services collection already has ${serviceCount} documents.`);
  }

  process.exit(0);
}

runSeed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
