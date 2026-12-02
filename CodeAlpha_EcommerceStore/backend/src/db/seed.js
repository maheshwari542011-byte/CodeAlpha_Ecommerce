const bcrypt = require('bcryptjs');
const { getDb, withTransaction } = require('./connection');
const { initSchema } = require('./schema');

const SEED_PRODUCTS = [
  {
    slug: 'aeropulse-anc-headphones',
    name: 'AeroPulse ANC Wireless Headphones',
    brand: 'SoundCore Studio',
    category: 'Audio & Sound',
    price: 129.99,
    originalPrice: 169.99,
    stock: 18,
    shortDescription: 'Hybrid active noise cancellation, 45h battery, foldable travel case, multipoint Bluetooth 5.3.',
    description:
      'Engineered for long flights, busy cafes, and deep focus sessions. AeroPulse combines 40mm custom neodymium drivers with adaptive -42dB hybrid ANC, plush memory-foam ear cushions, and USB-C fast charging that gives 6 hours of playback in 10 minutes.',
    images: [
      '/assets/products/aeropulse-front.svg',
      '/assets/products/aeropulse-side.svg',
      '/assets/products/aeropulse-case.svg'
    ],
    specs: {
      Driver: '40mm Custom Dynamic',
      NoiseCancellation: 'Hybrid ANC (-42dB)',
      BatteryLife: '45 Hours (ANC On)',
      Connectivity: 'Bluetooth 5.3 + USB-C Audio',
      Weight: '248g',
      Charging: 'USB-C Fast Charge'
    },
    tags: ['wireless', 'noise-cancelling', 'bluetooth', 'usb-c', 'foldable'],
    useCases: ['travel', 'wfh', 'commute', 'coding']
  },
  {
    slug: 'keychron-nova-tkl-mechanical',
    name: 'NovaType 75% Mechanical Keyboard',
    brand: 'KeyForge',
    category: 'Workspace & Tech',
    price: 109.0,
    originalPrice: 139.0,
    stock: 14,
    shortDescription: 'Hot-swappable tactile switches, CNC aluminum frame, tri-mode wireless, Mac/Windows layout.',
    description:
      'Built for developers and writers who care about feel and acoustics. Features gasket-mounted PBT keycaps, silent tactile switches, per-key white/amber backlight, and seamless switching across 3 Bluetooth devices plus 2.4GHz and USB-C wired modes.',
    images: [
      '/assets/products/novatype-front.svg',
      '/assets/products/novatype-angle.svg',
      '/assets/products/novatype-switches.svg'
    ],
    specs: {
      Layout: '75% Compact (84 Keys)',
      Switches: 'Hot-Swappable Tactile Brown',
      Connectivity: 'Tri-Mode (USB-C / 2.4G / BT 5.1)',
      Frame: 'Anodized CNC Aluminum',
      BatteryLife: '180 Hours (Backlight Off)',
      Weight: '790g'
    },
    tags: ['mechanical', 'wireless', 'ergonomic', 'usb-c', 'compact'],
    useCases: ['coding', 'wfh', 'gaming', 'office']
  },
  {
    slug: 'ergoglide-vertical-mouse',
    name: 'ErgoGlide Pro Vertical Mouse',
    brand: 'PostureLab',
    category: 'Workspace & Tech',
    price: 54.99,
    originalPrice: 69.99,
    stock: 26,
    shortDescription: '57-degree ergonomic grip, silent magnetic scroll wheel, 4000 DPI sensor, USB-C rechargeable.',
    description:
      'Reduces forearm pronation during 8-hour workdays with a natural 57-degree handshake angle. Dual-mode Bluetooth and 2.4GHz receiver let you glide smoothly across two monitors with customizable thumb shortcuts.',
    images: [
      '/assets/products/ergoglide-front.svg',
      '/assets/products/ergoglide-side.svg',
      '/assets/products/ergoglide-detail.svg'
    ],
    specs: {
      Sensor: '4000 DPI Optical',
      Angle: '57° Ergonomic Vertical',
      Connectivity: 'Bluetooth 5.0 + 2.4GHz Dongle',
      BatteryLife: '60 Days per Charge',
      Weight: '112g',
      Charging: 'USB-C'
    },
    tags: ['ergonomic', 'wireless', 'usb-c', 'silent', 'budget'],
    useCases: ['wfh', 'coding', 'office', 'gift']
  },
  {
    slug: 'lumidesk-4k-webcam',
    name: 'LumiCam 4K Auto-Frame Webcam',
    brand: 'OptiView',
    category: 'Workspace & Tech',
    price: 89.5,
    originalPrice: 115.0,
    stock: 11,
    shortDescription: '4K Sony STARVIS sensor, dual beamforming mics, magnetic privacy shutter, clip + tripod mount.',
    description:
      'Look studio-sharp in every standup, client pitch, or live stream. Large f/1.8 aperture captures natural color even in dim home offices, while AI auto-framing keeps you centered when you move.',
    images: [
      '/assets/products/lumicam-front.svg',
      '/assets/products/lumicam-mount.svg',
      '/assets/products/lumicam-shutter.svg'
    ],
    specs: {
      Resolution: '4K UHD @ 30fps / 1080p @ 60fps',
      Sensor: '1/2.8" Low-Light CMOS',
      Microphones: 'Dual Noise-Reducing Mics',
      FieldOfView: '78° / 90° Adjustable',
      Connectivity: 'USB-C Plug & Play',
      Weight: '138g'
    },
    tags: ['4k', 'usb-c', 'streaming', 'privacy-shutter'],
    useCases: ['wfh', 'creative', 'office', 'streaming']
  },
  {
    slug: 'nomad-tech-backpack-24l',
    name: 'NomadVault 24L Tech Backpack',
    brand: 'RoamGear',
    category: 'Travel & Everyday',
    price: 94.0,
    originalPrice: 119.0,
    stock: 9,
    shortDescription: 'Water-resistant ballistic nylon, suspended 16" laptop sleeve, external USB-C pass-through.',
    description:
      'Designed as a single-bag companion for weekend flights and daily commutes. Features a TSA-friendly clamshell tech bay, hidden passport pocket, luggage strap, and breathable air-mesh back panel.',
    images: [
      '/assets/products/nomadvault-front.svg',
      '/assets/products/nomadvault-open.svg',
      '/assets/products/nomadvault-side.svg'
    ],
    specs: {
      Capacity: '24 Liters (Carry-On Approved)',
      LaptopFit: 'Up to 16-inch MacBook Pro',
      Material: '1680D Ballistic Recycled Nylon',
      WeatherResistance: 'IPX4 Water-Repellent Zippers',
      Dimensions: '46 x 31 x 17 cm',
      Weight: '980g'
    },
    tags: ['portable', 'water-resistant', 'usb-c', 'carry-on'],
    useCases: ['travel', 'commute', 'wfh', 'coding']
  },
  {
    slug: 'voltcore-gan-100w-charger',
    name: 'VoltCore 100W GaN 4-Port Charger',
    brand: 'PulseGrid',
    category: 'Travel & Everyday',
    price: 49.99,
    originalPrice: 64.99,
    stock: 32,
    shortDescription: '3x USB-C PD 3.0 + 1x USB-A, foldable prongs, charges laptop + phone + tablet simultaneously.',
    description:
      'Replace four bulky power bricks with one pocket-sized GaN II charger. Smart power allocation delivers up to 100W to a single laptop or dynamically balances across four devices with active thermal monitoring.',
    images: [
      '/assets/products/voltcore-front.svg',
      '/assets/products/voltcore-ports.svg',
      '/assets/products/voltcore-plug.svg'
    ],
    specs: {
      MaxOutput: '100W Total Power Delivery',
      Ports: '3x USB-C PD 3.0 + 1x USB-A QC',
      Technology: 'GaN II High-Efficiency Chipset',
      PlugType: 'Foldable US + EU/UK/IN Adapters',
      Dimensions: '68 x 65 x 31 mm',
      Weight: '205g'
    },
    tags: ['usb-c', 'compact', 'portable', 'budget', 'fast-charge'],
    useCases: ['travel', 'wfh', 'coding', 'gift']
  },
  {
    slug: 'sonicpocket-mini-speaker',
    name: 'SonicPocket Waterproof Speaker',
    brand: 'SoundCore Studio',
    category: 'Audio & Sound',
    price: 44.5,
    originalPrice: 59.0,
    stock: 22,
    shortDescription: 'IP67 dust/waterproof, 16h playtime, passive bass radiator, stereo pairing, carabiner loop.',
    description:
      'Palm-sized acoustic punch built for hotel rooms, hikes, and desk backgrounds. Dual-speaker TWS pairing lets you link two units for wide stereo sound.',
    images: [
      '/assets/products/sonicpocket-front.svg',
      '/assets/products/sonicpocket-side.svg',
      '/assets/products/sonicpocket-loop.svg'
    ],
    specs: {
      OutputPower: '15W RMS Full-Range + Bass Radiator',
      Protection: 'IP67 Waterproof & Floatable',
      BatteryLife: '16 Hours',
      Connectivity: 'Bluetooth 5.3 + Aux',
      Weight: '295g',
      Charging: 'USB-C'
    },
    tags: ['wireless', 'compact', 'portable', 'waterproof', 'budget'],
    useCases: ['travel', 'fitness', 'gift']
  },
  {
    slug: 'studio-condenser-usb-mic',
    name: 'VoxClear Pro USB-C Condenser Mic',
    brand: 'SoundCore Studio',
    category: 'Audio & Sound',
    price: 79.0,
    originalPrice: 99.0,
    stock: 4,
    shortDescription: 'Cardioid studio capsule, zero-latency headphone monitoring, tap-to-mute LED, desk stand.',
    description:
      'Broadcast-grade voice clarity for podcasts, pair programming calls, and voiceovers. Features an internal pop filter, hardware gain dial, and solid weighted desk base.',
    images: [
      '/assets/products/voxclear-front.svg',
      '/assets/products/voxclear-dial.svg',
      '/assets/products/voxclear-stand.svg'
    ],
    specs: {
      PolarPattern: 'Cardioid Directional',
      SampleRate: '24-bit / 96kHz',
      Monitoring: '3.5mm Zero-Latency Jack',
      Connectivity: 'USB-C to USB-C / USB-A',
      Controls: 'Gain Knob + Tap-to-Mute',
      Weight: '460g'
    },
    tags: ['usb-c', 'studio', 'streaming', 'podcast'],
    useCases: ['wfh', 'creative', 'gaming', 'streaming']
  },
  {
    slug: 'pulsefit-amoled-smartwatch',
    name: 'PulseFit S3 AMOLED Smartwatch',
    brand: 'VeloTrack',
    category: 'Fitness & Lifestyle',
    price: 139.0,
    originalPrice: 179.0,
    stock: 15,
    shortDescription: '1.43" 60Hz AMOLED, dual-band GPS, 12-day battery, SpO2 & sleep coaching, 5ATM waterproof.',
    description:
      'Track runs, strength sessions, recovery readiness, and notifications without daily charging anxiety. Wrapped in a featherlight aerospace aluminum bezel with quick-release fluoroelastomer bands.',
    images: [
      '/assets/products/pulsefit-front.svg',
      '/assets/products/pulsefit-side.svg',
      '/assets/products/pulsefit-strap.svg'
    ],
    specs: {
      Display: '1.43" AMOLED (466x466, 1000 nits)',
      Navigation: 'Dual-Band GPS + GLONASS',
      WaterResistance: '5ATM (50 Meters)',
      BatteryLife: '12 Days Typical Use',
      Sensors: 'HR, SpO2, Skin Temp, Accelerometer',
      Weight: '36g (Case)'
    },
    tags: ['wireless', 'waterproof', 'gps', 'amoled'],
    useCases: ['fitness', 'travel', 'gift']
  },
  {
    slug: 'hydroglow-insulated-bottle',
    name: 'HydroTemp Smart Insulated Flask 750ml',
    brand: 'VeloTrack',
    category: 'Fitness & Lifestyle',
    price: 34.99,
    originalPrice: 44.99,
    stock: 40,
    shortDescription: '24h cold / 12h hot vacuum steel, touch-LED temp cap, hydration reminder ring.',
    description:
      'Food-grade 18/8 stainless steel flask with an integrated OLED temperature cap and subtle 2-hour hydration glow reminder. Fits standard backpack side pockets and car cupholders.',
    images: [
      '/assets/products/hydrotemp-front.svg',
      '/assets/products/hydrotemp-cap.svg',
      '/assets/products/hydrotemp-base.svg'
    ],
    specs: {
      Capacity: '750ml (25.4 oz)',
      Material: '18/8 BPA-Free Stainless Steel',
      Insulation: 'Double-Wall Vacuum Copper-Lined',
      Retention: '24h Cold / 12h Hot',
      CapBattery: 'USB-C Rechargeable (30 Days)',
      Weight: '340g'
    },
    tags: ['portable', 'budget', 'usb-c', 'eco'],
    useCases: ['fitness', 'travel', 'wfh', 'gift']
  },
  {
    slug: 'dockpro-usb4-11in1-hub',
    name: 'DockPro 11-in-1 Dual 4K USB-C Hub',
    brand: 'KeyForge',
    category: 'Workspace & Tech',
    price: 74.99,
    originalPrice: 95.0,
    stock: 3,
    shortDescription: 'Dual 4K60 HDMI, 100W PD pass-through, Gigabit Ethernet, SD/TF 4.0, 10Gbps USB-A/C.',
    description:
      'Turn one laptop USB-C port into a full dual-monitor workstation. Machined aluminum heat-sink body prevents thermal throttling during heavy file transfers.',
    images: [
      '/assets/products/dockpro-front.svg',
      '/assets/products/dockpro-ports.svg',
      '/assets/products/dockpro-cable.svg'
    ],
    specs: {
      VideoOutput: '2x HDMI 2.0 (4K @ 60Hz)',
      PowerDelivery: 'Up to 100W Host Charging',
      Networking: '1Gbps RJ45 Ethernet',
      DataPorts: '3x USB 3.2 (10Gbps) + SD/MicroSD',
      Chassis: 'Space-Gray Anodized Aluminum',
      Weight: '165g'
    },
    tags: ['usb-c', '4k', 'compact', 'aluminum'],
    useCases: ['wfh', 'coding', 'creative', 'office']
  },
  {
    slug: 'halo-monitor-lightbar',
    name: 'HaloBar Asymmetric Desk Monitor Light',
    brand: 'PostureLab',
    category: 'Workspace & Tech',
    price: 59.99,
    originalPrice: 79.99,
    stock: 0,
    shortDescription: 'Zero screen-glare optics, wireless rotary dimmer puck, CRI 97+ true-color LEDs.',
    description:
      'Illuminates your keyboard and notebook with warm-to-cool stepless lighting while keeping zero reflection on your monitor. Clamps effortlessly onto flat or curved displays.',
    images: [
      '/assets/products/halobar-front.svg',
      '/assets/products/halobar-puck.svg',
      '/assets/products/halobar-clamp.svg'
    ],
    specs: {
      ColorRendering: 'CRI Ra > 97',
      ColorTemp: '2700K - 6500K Stepless',
      Control: 'Wireless Aluminum Rotary Puck',
      Power: 'USB-C 5V/1A',
      Length: '48cm Bar',
      Weight: '410g'
    },
    tags: ['ergonomic', 'wireless', 'usb-c', 'budget'],
    useCases: ['wfh', 'coding', 'creative', 'office']
  }
];

async function seedDatabase({ force = false } = {}) {
  initSchema();
  const db = getDb();

  const existingProducts = db.prepare('SELECT COUNT(*) AS cnt FROM products').get().cnt;
  if (existingProducts > 0 && !force) {
    return { seeded: false, reason: 'Database already populated' };
  }

  const demoCustomerHash = await bcrypt.hash('DemoPass123!', 10);
  const demoAdminHash = await bcrypt.hash('AdminPass123!', 10);
  const reviewerHash = await bcrypt.hash('ReviewerPass123!', 10);

  withTransaction(() => {
    if (force) {
      db.exec(`
        DELETE FROM order_items;
        DELETE FROM orders;
        DELETE FROM cart_items;
        DELETE FROM wishlist_items;
        DELETE FROM reviews;
        DELETE FROM addresses;
        DELETE FROM products;
        DELETE FROM users;
      `);
    }

    // Users
    const insertUser = db.prepare(
      'INSERT OR IGNORE INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
    );
    insertUser.run('Alex Rivera', 'alex.demo@novacart.dev', demoCustomerHash, 'customer');
    insertUser.run('Maya Lin (Store Admin)', 'admin@novacart.dev', demoAdminHash, 'admin');
    insertUser.run('Priya Sharma', 'priya@novacart.dev', reviewerHash, 'customer');
    insertUser.run('Jordan Patel', 'jordan@novacart.dev', reviewerHash, 'customer');

    const alex = db.prepare('SELECT id, name FROM users WHERE email = ?').get('alex.demo@novacart.dev');
    const priya = db.prepare('SELECT id, name FROM users WHERE email = ?').get('priya@novacart.dev');
    const jordan = db.prepare('SELECT id, name FROM users WHERE email = ?').get('jordan@novacart.dev');

    // Products
    const insertProduct = db.prepare(
      `INSERT INTO products
       (slug, name, brand, category, price, original_price, stock, short_description, description, images_json, specs_json, tags_json, use_cases_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const productMap = new Map();
    for (const p of SEED_PRODUCTS) {
      const res = insertProduct.run(
        p.slug,
        p.name,
        p.brand,
        p.category,
        p.price,
        p.originalPrice,
        p.stock,
        p.shortDescription,
        p.description,
        JSON.stringify(p.images),
        JSON.stringify(p.specs),
        JSON.stringify(p.tags),
        JSON.stringify(p.useCases)
      );
      productMap.set(p.slug, Number(res.lastInsertRowid));
    }

    // Reviews
    const seedReviews = [
      ['aeropulse-anc-headphones', priya, 5, 'Silence on 9-hour flights', 'The ANC cuts out cabin rumble effortlessly and multipoint switching between my laptop and phone works without hiccups.'],
      ['aeropulse-anc-headphones', jordan, 5, 'All-day comfort for coding', 'Memory foam pads do not clamp too hard even with glasses on. Battery lasted an entire work week.'],
      ['keychron-nova-tkl-mechanical', priya, 5, 'Thocky feel out of the box', 'Aluminum chassis feels rock solid. Switching between Mac and Linux over Bluetooth + 2.4GHz is instant.'],
      ['keychron-nova-tkl-mechanical', jordan, 4, 'Compact & reliable', '75% layout saves so much mouse room. Wish the carrying sleeve was included, otherwise 10/10.'],
      ['ergoglide-vertical-mouse', priya, 5, 'Saved my wrist!', 'After two weeks of daily coding, wrist tension is completely gone. Very quiet clicks for calls.'],
      ['lumicam-4k-webcam', jordan, 5, 'Crisp even in dim room lighting', 'Huge upgrade over built-in laptop cams. Privacy shutter clicks cleanly into place.'],
      ['nomad-tech-backpack-24l', priya, 5, 'Fits a 16-inch laptop + 3-day clothes', 'Took this on two domestic flights as my personal item. Clamshell opening makes packing cables effortless.'],
      ['voltcore-gan-100w-charger', jordan, 5, 'One brick for everything', 'Charges my MacBook Pro and phone at full speed while staying surprisingly cool.'],
      ['sonicpocket-mini-speaker', priya, 4, 'Big sound for its size', 'Super easy to clip onto a backpack. Great clarity for podcasts and acoustic music.'],
      ['studio-condenser-usb-mic', jordan, 5, 'Clear voice on team calls', 'Tap-to-mute LED ring at the top is super intuitive during meetings.'],
      ['pulsefit-amoled-smartwatch', priya, 5, 'Screen is bright outdoors', 'GPS locks in under 5 seconds and 10+ day battery life is completely accurate.'],
      ['hydroglow-insulated-bottle', jordan, 5, 'Water stays ice cold all day', 'The gentle reminder ring actually got me drinking more water at my desk.'],
      ['dockpro-usb4-11in1-hub', priya, 5, 'Dual 4K60 works flawlessly', 'Finally a single-cable desk setup with reliable gigabit Ethernet and 100W pass-through.'],
      ['halo-monitor-lightbar', jordan, 4, 'Zero glare on matte monitors', 'Wireless rotary puck feels premium on the desk. Hoping it restocks soon so I can buy another!']
    ];

    const insertReview = db.prepare(
      'INSERT INTO reviews (product_id, user_id, author_name, rating, title, comment) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const [slug, reviewer, rating, title, comment] of seedReviews) {
      const pid = productMap.get(slug);
      if (pid && reviewer) {
        insertReview.run(pid, reviewer.id, reviewer.name, rating, title, comment);
      }
    }

    // Update product rating aggregates
    db.exec(`
      UPDATE products
      SET rating_avg = COALESCE((SELECT ROUND(AVG(rating), 1) FROM reviews WHERE reviews.product_id = products.id), 4.5),
          review_count = (SELECT COUNT(*) FROM reviews WHERE reviews.product_id = products.id);
    `);

    // Addresses for Demo Customer
    db.prepare(
      `INSERT INTO addresses (user_id, label, full_name, phone, line1, line2, city, state, postal_code, country, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      alex.id,
      'Home',
      'Alex Rivera',
      '+91 98765 43210',
      '42 Indiranagar 100ft Road',
      'Apt 4B, Maple Crest',
      'Bengaluru',
      'Karnataka',
      '560038',
      'India',
      1
    );
    db.prepare(
      `INSERT INTO addresses (user_id, label, full_name, phone, line1, line2, city, state, postal_code, country, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      alex.id,
      'Studio Office',
      'Alex Rivera',
      '+91 98765 43210',
      'Tower B, CyberHub Tech Park',
      'Floor 6, Desk 14',
      'Gurugram',
      'Haryana',
      '122002',
      'India',
      0
    );

    // Wishlist & Cart item for Alex so evaluators immediately see return-visit cart + saved-for-later + wishlist
    const aeroId = productMap.get('aeropulse-anc-headphones');
    const mouseId = productMap.get('ergoglide-vertical-mouse');
    const chargerId = productMap.get('voltcore-gan-100w-charger');
    const kbId = productMap.get('keychron-nova-tkl-mechanical');
    const watchId = productMap.get('pulsefit-amoled-smartwatch');

    db.prepare('INSERT INTO wishlist_items (user_id, product_id) VALUES (?, ?)').run(alex.id, kbId);
    db.prepare('INSERT INTO wishlist_items (user_id, product_id) VALUES (?, ?)').run(alex.id, watchId);

    db.prepare(
      "INSERT INTO cart_items (user_id, product_id, quantity, status) VALUES (?, ?, ?, 'active')"
    ).run(alex.id, mouseId, 1);
    db.prepare(
      "INSERT INTO cart_items (user_id, product_id, quantity, status) VALUES (?, ?, ?, 'saved')"
    ).run(alex.id, chargerId, 1);

    // Sample Orders for Alex (1 Shipped, 1 Confirmed so user can test tracking + cancel)
    const now = Date.now();
    const d1 = new Date(now - 3 * 86400000).toISOString();
    const d2 = new Date(now - 2 * 86400000).toISOString();
    const d3 = new Date(now - 1 * 86400000).toISOString();
    const d4 = new Date(now - 2 * 3600000).toISOString();

    const shippedOrderAddr = {
      label: 'Home',
      fullName: 'Alex Rivera',
      phone: '+91 98765 43210',
      line1: '42 Indiranagar 100ft Road',
      line2: 'Apt 4B, Maple Crest',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560038',
      country: 'India'
    };

    const order1Res = db
      .prepare(
        `INSERT INTO orders
         (order_number, user_id, status, payment_method, payment_status, payment_reference, shipping_address_json, subtotal, shipping_fee, tax, grand_total, timeline_json, created_at)
         VALUES (?, ?, 'Shipped', 'UPI', 'Paid (Simulated)', 'UPI (alex@okaxis)', ?, 129.99, 0, 10.4, 140.39, ?, ?)`
      )
      .run(
        'NC-2026-84210',
        alex.id,
        JSON.stringify(shippedOrderAddr),
        JSON.stringify([
          { status: 'Confirmed', timestamp: d1, note: 'Order placed via UPI (Paid (Simulated)).' },
          { status: 'Packed', timestamp: d2, note: 'Packed at Bengaluru Fulfillment Hub.' },
          { status: 'Shipped', timestamp: d3, note: 'Dispatched via BlueDart Express (AWB #BD772910).' }
        ]),
        d1
      );

    db.prepare(
      `INSERT INTO order_items (order_id, product_id, product_name, product_image, unit_price, quantity, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      Number(order1Res.lastInsertRowid),
      aeroId,
      'AeroPulse ANC Wireless Headphones',
      '/assets/products/aeropulse-front.svg',
      129.99,
      1,
      129.99
    );

    const order2Res = db
      .prepare(
        `INSERT INTO orders
         (order_number, user_id, status, payment_method, payment_status, payment_reference, shipping_address_json, subtotal, shipping_fee, tax, grand_total, timeline_json, created_at)
         VALUES (?, ?, 'Confirmed', 'Card', 'Paid (Simulated)', 'Card ending •••• 4242', ?, 49.99, 9.99, 4.0, 63.98, ?, ?)`
      )
      .run(
        'NC-2026-91504',
        alex.id,
        JSON.stringify(shippedOrderAddr),
        JSON.stringify([
          { status: 'Confirmed', timestamp: d4, note: 'Order placed via Card (Paid (Simulated)).' }
        ]),
        d4
      );

    db.prepare(
      `INSERT INTO order_items (order_id, product_id, product_name, product_image, unit_price, quantity, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      Number(order2Res.lastInsertRowid),
      chargerId,
      'VoltCore 100W GaN 4-Port Charger',
      '/assets/products/voltcore-front.svg',
      49.99,
      1,
      49.99
    );
  });

  return { seeded: true, count: SEED_PRODUCTS.length };
}

async function seedDatabaseIfEmpty() {
  return seedDatabase({ force: false });
}

if (require.main === module) {
  seedDatabase({ force: true })
    .then((result) => {
      console.log('Seed completed:', result);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = {
  seedDatabase,
  seedDatabaseIfEmpty,
  SEED_PRODUCTS
};
