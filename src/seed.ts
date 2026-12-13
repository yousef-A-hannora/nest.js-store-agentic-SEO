import 'dotenv/config';
import { DataSource } from 'typeorm';
import { ProductEntity } from './products/product.entity';
import { Category } from './categories/category.entity';
import { User } from './Users/user.entity';
import { Review } from './Reviews/reviews.entity';
import { auth } from './auth/auth.entity';
import { Address } from './addresses/address.entity';
import { Cart } from './cart/cart.entity';
import { CartItem } from './cart/cart-item.entity';
import { Order } from './orders/order.entity';
import { OrderItem } from './orders/order-item.entity';
import { Payment } from './payments/payment.entity';
import { SlugRedirect } from './seo/slug-redirect.entity';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProductCondition,
  SeoStatus,
  roles,
} from './utils/enums';
import { hashPassword } from './utils/passwordHash';

async function runSeed() {
  const dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DATABASE_NAME || 'ecommerce_db',
    synchronize: true,
    entities: [
      ProductEntity,
      Category,
      User,
      Review,
      auth,
      Address,
      Cart,
      CartItem,
      Order,
      OrderItem,
      Payment,
      SlugRedirect,
    ],
  });

  await dataSource.initialize();
  console.log('Connected to PostgreSQL for Aurelia Store seed.');

  const userRepo = dataSource.getRepository(User);
  const categoryRepo = dataSource.getRepository(Category);
  const productRepo = dataSource.getRepository(ProductEntity);
  const reviewRepo = dataSource.getRepository(Review);
  const orderRepo = dataSource.getRepository(Order);
  const paymentRepo = dataSource.getRepository(Payment);

  // 1. Seed Users (Admin, Trader, Customers) — idempotent role & password sync
  const ensureUser = async (
    email: string,
    name: string,
    userType: roles,
    rawPassword: string,
    phone: string,
  ) => {
    const password = await hashPassword(rawPassword);
    const existing = await userRepo.findOne({ where: { email } });
    if (existing) {
      existing.name = name;
      existing.userType = userType;
      existing.password = password;
      existing.phone = phone;
      existing.isAccountVerified = true;
      existing.profileCompleted = true;
      existing.isDeleted = false;
      return userRepo.save(existing);
    }
    return userRepo.save(
      userRepo.create({
        email,
        name,
        phone,
        userType,
        password,
        isAccountVerified: true,
        profileCompleted: true,
        isDeleted: false,
      }),
    );
  };

  const adminUser = await ensureUser(
    'admin@aurelia.store',
    'Aurelia System Admin',
    roles.ADMIN,
    'AureliaAdmin123!',
    '+1 212 555 0140',
  );
  await ensureUser(
    'trader@aurelia.store',
    'Atelier Merchandiser',
    roles.TRADER,
    'AureliaTrader123!',
    '+1 212 555 0182',
  );
  const customerUser = await ensureUser(
    'customer@aurelia.store',
    'Julian Vance',
    roles.CUSTOMER,
    'AureliaClient123!',
    '+45 33 14 28 90',
  );
  const secondCustomer = await ensureUser(
    'tarek@aurelia.store',
    'Tarek Al-Mansour',
    roles.CUSTOMER,
    'AureliaClient123!',
    '+966 50 482 1900',
  );

  // 2. Seed Categories
  const categorySeeds = [
    {
      name: 'Audio & Acoustics',
      slug: 'audio-acoustics',
      description:
        'Precision-machined wireless speakers and studio reference headphones engineered for warm, room-filling clarity.',
      metaTitle: 'Audio & Acoustics — Sculptural Wireless Sound | Aurelia',
      metaDescription:
        'Discover sculptural anodized aluminum speakers and studio over-ear headphones crafted for architectural spaces.',
      ogImage: '/uploads/products/prod-speaker.webp',
    },
    {
      name: 'Architectural Lighting',
      slug: 'architectural-lighting',
      description:
        'Cordless alabaster and satin brass luminaires designed to bring quiet, circadian warmth to modern interiors.',
      metaTitle: 'Architectural Lighting — Cordless Alabaster Lamps | Aurelia',
      metaDescription:
        'Explore hand-blown frosted alabaster and satin brass lighting pieces for serene residential and studio environments.',
      ogImage: '/uploads/products/prod-lamp.webp',
    },
    {
      name: 'Coffee & Ritual',
      slug: 'coffee-ritual',
      description:
        'Thermal-regulated pour-over kettles and tactile ceramic brewing instruments built for unhurried morning rituals.',
      metaTitle: 'Coffee & Ritual — Precision Pour-Over Instruments | Aurelia',
      metaDescription:
        'Shop precision gooseneck pour-over kettles and matte obsidian brewing tools crafted for specialty coffee.',
      ogImage: '/uploads/products/prod-kettle.webp',
    },
    {
      name: 'Horology',
      slug: 'horology',
      description:
        'Small-batch mechanical timepieces in grade-5 titanium with Swiss automatic movements and vegetable-tanned straps.',
      metaTitle: 'Horology — Grade-5 Titanium Mechanical Watches | Aurelia',
      metaDescription:
        'Timeless 38mm mechanical dress watches crafted in brushed titanium with sapphire crystal and calfskin leather.',
      ogImage: '/uploads/products/prod-watch.webp',
    },
    {
      name: 'Desk Architecture',
      slug: 'desk-architecture',
      description:
        'Honed Italian travertine trays and solid brass workspace anchors that bring tactile order to daily work.',
      metaTitle: 'Desk Architecture — Travertine & Brass Objects | Aurelia',
      metaDescription:
        'Elevate your workspace with honed travertine valet trays and machined brass desk accessories.',
      ogImage: '/uploads/products/prod-desk-tray.webp',
    },
    {
      name: 'Leather & Home',
      slug: 'leather-home',
      description:
        'Vegetable-tanned weekender totes and smoked botanical apothecary vessels composed for slow living.',
      metaTitle: 'Leather & Home — Full-Grain Carry & Botanicals | Aurelia',
      metaDescription:
        'Full-grain espresso leather totes and Hinoki fluted glass candles crafted in small numbered batches.',
      ogImage: '/uploads/products/prod-tote.webp',
    },
  ];

  const categoryBySlug = new Map<string, Category>();
  for (const cat of categorySeeds) {
    let entity = await categoryRepo.findOne({ where: { slug: cat.slug } });
    if (!entity) {
      entity = await categoryRepo.save(
        categoryRepo.create({ ...cat, robots: 'index, follow' }),
      );
    }
    categoryBySlug.set(cat.slug, entity);
  }

  // 3. Seed 1,000 Products (16 bespoke flagship + 984 deterministic atelier variations)
  interface SeedProduct {
    title: string;
    slug: string;
    categorySlug: string;
    price: number;
    compareAtPrice: number | null;
    stock: number;
    sku: string;
    gtin: string;
    brand: string;
    thumbnailUrl: string;
    thumbnailAlt: string | null;
    images: Array<{ url: string; alt: string }>;
    shortDescription: string | null;
    description: string;
    specifications: Record<string, string>;
    highlights: string[];
    useCases: string[];
    faqs: Array<{ question: string; answer: string }>;
    metaTitle: string | null;
    metaDescription: string | null;
    focusKeyword: string | null;
    keywords: string[];
    seoStatus: SeoStatus;
    seoScore: number | null;
  }

  const productSeeds: SeedProduct[] = [
    {
      title: 'Solis One Wireless Reference Speaker',
      slug: 'solis-one-wireless-reference-speaker',
      categorySlug: 'audio-acoustics',
      price: 890,
      compareAtPrice: 980,
      stock: 14,
      sku: 'AUR-AUD-01',
      gtin: '0890142001014',
      brand: 'Aurelia Acoustics',
      thumbnailUrl: '/uploads/products/prod-speaker.webp',
      thumbnailAlt:
        'Solis One wireless speaker in matte obsidian aluminum and brushed brass',
      images: [
        {
          url: '/uploads/products/prod-speaker.webp',
          alt: 'Solis One front studio elevation',
        },
      ],
      shortDescription:
        '360° omnidirectional wireless speaker milled from obsidian anodized aluminum with brushed brass acoustic grille.',
      description:
        'Milled from a single billet of matte obsidian anodized aluminum and finished with a precision-perforated brushed brass acoustic ring, Solis One delivers 360-degree omnidirectional sound calibrated for architectural living spaces.',
      specifications: {
        Chassis: 'Bead-blasted 6061 anodized aluminum & solid brass',
        Connectivity: 'Wi-Fi 6, AirPlay 2, Bluetooth 5.3, USB-C DAC',
        Weight: '3.4 kg',
      },
      highlights: [
        'CNC-machined obsidian aluminum enclosure with zero resonance',
        'Active spatial room calibration adapts to corner or shelf placement',
      ],
      useCases: ['Architectural living rooms & open-plan lofts'],
      faqs: [
        {
          question: 'Can two Solis One speakers be paired in true stereo?',
          answer:
            'Yes. Link any two Solis One units wirelessly for dedicated left/right stereo separation.',
        },
      ],
      metaTitle: 'Solis One Wireless Reference Speaker | Aurelia Acoustics',
      metaDescription:
        'Sculptural 360° wireless speaker milled from matte obsidian aluminum and brushed brass. Active room calibration and lossless streaming.',
      focusKeyword: 'wireless reference speaker',
      keywords: ['wireless reference speaker', 'anodized aluminum speaker'],
      seoStatus: SeoStatus.OPTIMIZED,
      seoScore: 100,
    },
    {
      title: 'Vespera Alabaster Cordless Table Lamp',
      slug: 'vespera-alabaster-cordless-table-lamp',
      categorySlug: 'architectural-lighting',
      price: 340,
      compareAtPrice: null,
      stock: 22,
      sku: 'AUR-LGT-02',
      gtin: '0890142001021',
      brand: 'Aurelia Atelier',
      thumbnailUrl: '/uploads/products/prod-lamp.webp',
      thumbnailAlt:
        'Vespera cordless table lamp with frosted alabaster dome and satin brass base',
      images: [
        { url: '/uploads/products/prod-lamp.webp', alt: 'Vespera lamp glowing' },
      ],
      shortDescription:
        'Cordless luminaire pairing hand-blown frosted alabaster glass with a weighted satin brass base and 48-hour battery.',
      description:
        'Blown from triple-etched frosted alabaster glass and anchored by a solid satin antique brass plinth, Vespera casts a calm, glare-free 2700K glow for up to 48 hours on a single USB-C charge.',
      specifications: {
        Diffuser: 'Hand-blown acid-etched opal alabaster glass',
        BatteryLife: 'Up to 48 hours (USB-C)',
      },
      highlights: [
        'High-CRI 95+ 2700K LED engine eliminates harsh glare',
        'Up to 48 hours cordless illumination per charge',
      ],
      useCases: ['Evening dining tables', 'Bedside circadian lighting'],
      faqs: [],
      metaTitle: 'Vespera Alabaster Cordless Table Lamp | Aurelia Atelier',
      metaDescription:
        'Hand-blown frosted alabaster glass and satin brass cordless table lamp with 3-stage touch dimming and 48-hour battery life.',
      focusKeyword: 'alabaster cordless table lamp',
      keywords: ['alabaster table lamp', 'cordless brass lamp'],
      seoStatus: SeoStatus.OPTIMIZED,
      seoScore: 100,
    },
    {
      title: 'Kova Precision Pour-Over Kettle',
      slug: 'kova-precision-pour-over-kettle',
      categorySlug: 'coffee-ritual',
      price: 225,
      compareAtPrice: 260,
      stock: 31,
      sku: 'AUR-RIT-03',
      gtin: '0890142001038',
      brand: 'Aurelia Atelier',
      thumbnailUrl: '/uploads/products/prod-kettle.webp',
      thumbnailAlt:
        'Kova matte black gooseneck pour-over kettle with walnut handle',
      images: [
        { url: '/uploads/products/prod-kettle.webp', alt: 'Kova kettle profile' },
      ],
      shortDescription:
        'PID temperature-controlled matte obsidian gooseneck kettle with sculpted dark walnut handle and brass finial.',
      description:
        'Engineered for repeatable manual extraction, Kova pairs a counterbalanced dark American walnut handle with a surgical-grade matte obsidian gooseneck spout for laminar flow control.',
      specifications: {
        Capacity: '900 ml',
        TemperatureRange: '40°C – 100°C (1° PID)',
      },
      highlights: ['Counterbalanced American walnut handle', '1° PID hold'],
      useCases: ['Pour-over specialty coffee', 'Ceremonial tea steeping'],
      faqs: [],
      metaTitle: 'Kova Precision Pour-Over Kettle | Aurelia Ritual',
      metaDescription:
        '900ml matte obsidian gooseneck electric kettle with single-degree PID control and sculpted American walnut handle.',
      focusKeyword: 'precision pour-over kettle',
      keywords: ['pour-over kettle', 'gooseneck electric kettle'],
      seoStatus: SeoStatus.OPTIMIZED,
      seoScore: 100,
    },
    {
      title: 'Meridian 38mm Mechanical Timepiece',
      slug: 'meridian-38mm-mechanical-timepiece',
      categorySlug: 'horology',
      price: 1280,
      compareAtPrice: null,
      stock: 9,
      sku: 'AUR-HOR-04',
      gtin: '0890142001045',
      brand: 'Aurelia Horology',
      thumbnailUrl: '/uploads/products/prod-watch.webp',
      thumbnailAlt:
        'Meridian 38mm titanium mechanical watch with champagne dial and brown leather strap',
      images: [
        { url: '/uploads/products/prod-watch.webp', alt: 'Meridian watch dial' },
      ],
      shortDescription:
        '38mm brushed grade-5 titanium automatic dress watch with champagne dial and espresso calfskin strap.',
      description:
        'Proportioned at a classic 38mm diameter and 9.4mm thinness, Meridian houses a regulated automatic movement inside a brushed grade-5 titanium case with box-domed sapphire crystal.',
      specifications: {
        CaseMaterial: 'Brushed Grade-5 Titanium',
        Movement: 'Caliber AU-04 Automatic, 68h reserve',
      },
      highlights: ['44g grade-5 titanium head', '68-hour power reserve'],
      useCases: ['Tailored daily wear', 'Modern horology collection'],
      faqs: [],
      metaTitle: 'Meridian 38mm Mechanical Titanium Watch | Aurelia Horology',
      metaDescription:
        'Thin 38mm grade-5 titanium automatic timepiece with champagne sunburst dial, sapphire crystal, and 68-hour power reserve.',
      focusKeyword: '38mm titanium mechanical watch',
      keywords: ['titanium dress watch', '38mm automatic watch'],
      seoStatus: SeoStatus.OPTIMIZED,
      seoScore: 100,
    },
    // 4 PENDING products queued for the Agentic SEO Bot to enrich!
    {
      title: 'Solis Studio Over-Ear Headphones',
      slug: 'solis-studio-over-ear-headphones',
      categorySlug: 'audio-acoustics',
      price: 540,
      compareAtPrice: 620,
      stock: 18,
      sku: 'AUR-AUD-05',
      gtin: '0890142001052',
      brand: 'Aurelia Acoustics',
      thumbnailUrl: '/uploads/products/prod-headphones.webp',
      thumbnailAlt: null,
      images: [{ url: '/uploads/products/prod-headphones.webp', alt: '' }],
      shortDescription: null,
      description:
        'Machined matte obsidian aluminum over-ear wireless headphones with cognac lambskin memory-foam cushions, 40mm beryllium drivers, and 45-hour adaptive ANC.',
      specifications: {
        Drivers: '40mm Beryllium-coated dynamic',
        BatteryLife: '45 hours ANC',
      },
      highlights: [],
      useCases: [],
      faqs: [],
      metaTitle: null,
      metaDescription: null,
      focusKeyword: null,
      keywords: [],
      seoStatus: SeoStatus.PENDING,
      seoScore: null,
    },
    {
      title: 'Monolith Travertine Valet Tray',
      slug: 'monolith-travertine-valet-tray',
      categorySlug: 'desk-architecture',
      price: 165,
      compareAtPrice: null,
      stock: 27,
      sku: 'AUR-DSK-06',
      gtin: '0890142001069',
      brand: 'Aurelia Atelier',
      thumbnailUrl: '/uploads/products/prod-desk-tray.webp',
      thumbnailAlt: null,
      images: [{ url: '/uploads/products/prod-desk-tray.webp', alt: '' }],
      shortDescription: null,
      description:
        'Solid honed Italian Tivoli travertine stone valet tray with an inlaid brushed solid brass divider bar and protective cork underside.',
      specifications: {
        Material: 'Honed Italian travertine & solid brass',
        Dimensions: '260 × 140 × 24 mm',
      },
      highlights: [],
      useCases: [],
      faqs: [],
      metaTitle: null,
      metaDescription: null,
      focusKeyword: null,
      keywords: [],
      seoStatus: SeoStatus.PENDING,
      seoScore: null,
    },
    {
      title: 'Atelier Structured Leather Weekender Tote',
      slug: 'atelier-structured-leather-weekender-tote',
      categorySlug: 'leather-home',
      price: 680,
      compareAtPrice: 750,
      stock: 11,
      sku: 'AUR-LTH-07',
      gtin: '0890142001076',
      brand: 'Aurelia Atelier',
      thumbnailUrl: '/uploads/products/prod-tote.webp',
      thumbnailAlt: null,
      images: [{ url: '/uploads/products/prod-tote.webp', alt: '' }],
      shortDescription: null,
      description:
        'Structured 26L weekender tote crafted from 2.2mm Tuscan vegetable-tanned espresso leather with sand-cast solid brass hardware and a padded 16-inch laptop sleeve.',
      specifications: {
        Leather: '2.2mm Tuscan vegetable-tanned calfskin',
        Capacity: '26L',
      },
      highlights: [],
      useCases: [],
      faqs: [],
      metaTitle: null,
      metaDescription: null,
      focusKeyword: null,
      keywords: [],
      seoStatus: SeoStatus.PENDING,
      seoScore: null,
    },
    {
      title: 'Hinoki & Smoked Amber Fluted Glass Candle',
      slug: 'hinoki-smoked-amber-fluted-glass-candle',
      categorySlug: 'leather-home',
      price: 88,
      compareAtPrice: null,
      stock: 46,
      sku: 'AUR-HOM-08',
      gtin: '0890142001083',
      brand: 'Aurelia Atelier',
      thumbnailUrl: '/uploads/products/prod-candle.webp',
      thumbnailAlt: null,
      images: [{ url: '/uploads/products/prod-candle.webp', alt: '' }],
      shortDescription: null,
      description:
        '280g soy-beeswax botanical candle with Japanese Hinoki cypress, smoked vetiver, and black cedarwood in a fluted smoked amber glass vessel with solid brass lid.',
      specifications: {
        BurnTime: '65 hours',
        Notes: 'Japanese Hinoki, Smoked Vetiver, Black Cedar',
      },
      highlights: [],
      useCases: [],
      faqs: [],
      metaTitle: null,
      metaDescription: null,
      focusKeyword: null,
      keywords: [],
      seoStatus: SeoStatus.PENDING,
      seoScore: null,
    },
    {
      title: 'Stratum Belt-Drive Vinyl Turntable',
      slug: 'stratum-belt-drive-vinyl-turntable',
      categorySlug: 'audio-acoustics',
      price: 1190,
      compareAtPrice: 1320,
      stock: 7,
      sku: 'AUR-AUD-09',
      gtin: '0890142001090',
      brand: 'Aurelia Acoustics',
      thumbnailUrl: '/uploads/products/prod-turntable.webp',
      thumbnailAlt: null,
      images: [{ url: '/uploads/products/prod-turntable.webp', alt: '' }],
      shortDescription: null,
      description:
        'Precision belt-drive analog turntable featuring a damped plinth, carbon-fiber tonearm, and factory-aligned elliptical moving-magnet cartridge.',
      specifications: { Drive: 'Belt-drive', Tonearm: 'Carbon-fiber' },
      highlights: [],
      useCases: [],
      faqs: [],
      metaTitle: null,
      metaDescription: null,
      focusKeyword: null,
      keywords: [],
      seoStatus: SeoStatus.PENDING,
      seoScore: null,
    },
    {
      title: 'Solstice Brushed Brass Floor Lamp',
      slug: 'solstice-brushed-brass-floor-lamp',
      categorySlug: 'architectural-lighting',
      price: 640,
      compareAtPrice: null,
      stock: 13,
      sku: 'AUR-LGT-10',
      gtin: '0890142001106',
      brand: 'Aurelia Atelier',
      thumbnailUrl: '/uploads/products/prod-floor-lamp.webp',
      thumbnailAlt: null,
      images: [{ url: '/uploads/products/prod-floor-lamp.webp', alt: '' }],
      shortDescription: null,
      description:
        'Slender brushed brass architectural reading lamp topped with a matte alabaster drum diffuser casting warm 2700K illumination.',
      specifications: { Material: 'Brushed brass', Height: '1480 mm' },
      highlights: [],
      useCases: [],
      faqs: [],
      metaTitle: null,
      metaDescription: null,
      focusKeyword: null,
      keywords: [],
      seoStatus: SeoStatus.PENDING,
      seoScore: null,
    },
    {
      title: 'Lumen Architectural Wall Sconce',
      slug: 'lumen-architectural-wall-sconce',
      categorySlug: 'architectural-lighting',
      price: 295,
      compareAtPrice: 340,
      stock: 19,
      sku: 'AUR-LGT-11',
      gtin: '0890142001113',
      brand: 'Aurelia Atelier',
      thumbnailUrl: '/uploads/products/prod-wall-sconce.webp',
      thumbnailAlt: null,
      images: [{ url: '/uploads/products/prod-wall-sconce.webp', alt: '' }],
      shortDescription: null,
      description:
        'Hardwired satin brass wall sconce with a fluted warm parchment shade for soft indirect illumination.',
      specifications: { Mount: 'Satin brass', Shade: 'Pleated parchment' },
      highlights: [],
      useCases: [],
      faqs: [],
      metaTitle: null,
      metaDescription: null,
      focusKeyword: null,
      keywords: [],
      seoStatus: SeoStatus.NEEDS_REVIEW,
      seoScore: null,
    },
    {
      title: 'Croma Dual-Boiler Espresso Machine',
      slug: 'croma-dual-boiler-espresso-machine',
      categorySlug: 'coffee-ritual',
      price: 1450,
      compareAtPrice: 1650,
      stock: 5,
      sku: 'AUR-RIT-12',
      gtin: '0890142001120',
      brand: 'Aurelia Atelier',
      thumbnailUrl: '/uploads/products/prod-espresso.webp',
      thumbnailAlt: null,
      images: [{ url: '/uploads/products/prod-espresso.webp', alt: '' }],
      shortDescription: null,
      description:
        'Commercial-grade stainless and matte obsidian dual-boiler espresso machine with rotary pump and PID stability.',
      specifications: { Boilers: 'Dual stainless', Portafilter: '58mm' },
      highlights: [],
      useCases: [],
      faqs: [],
      metaTitle: null,
      metaDescription: null,
      focusKeyword: null,
      keywords: [],
      seoStatus: SeoStatus.PENDING,
      seoScore: null,
    },
    {
      title: 'Kuro Stoneware Espresso Cup Set',
      slug: 'kuro-stoneware-espresso-cup-set',
      categorySlug: 'coffee-ritual',
      price: 74,
      compareAtPrice: null,
      stock: 38,
      sku: 'AUR-RIT-13',
      gtin: '0890142001137',
      brand: 'Aurelia Atelier',
      thumbnailUrl: '/uploads/products/prod-ceramic-mug.webp',
      thumbnailAlt: 'Kuro stoneware espresso cup with rich golden crema',
      images: [{ url: '/uploads/products/prod-ceramic-mug.webp', alt: 'Kuro ceramic espresso cup' }],
      shortDescription:
        'Thick-walled kiln-fired stoneware espresso cups crafted for heat retention and crema clarity.',
      description:
        'Thick-walled porcelain and stoneware espresso cups engineered to retain thermal stability and cradle dense golden crema.',
      specifications: { Capacity: '90 ml (Pair)', Material: 'Vitrified stoneware' },
      highlights: ['6mm thermal wall thickness', 'Curved interior base preserves crema'],
      useCases: ['Morning espresso service'],
      faqs: [],
      metaTitle: 'Kuro Stoneware Espresso Cup Set (Pair) | Aurelia Atelier',
      metaDescription:
        'High-fired thick-walled stoneware espresso cups engineered to preserve crema and temperature. Sold as a matched pair.',
      focusKeyword: 'stoneware espresso cup set',
      keywords: ['espresso cups', 'stoneware coffee cup'],
      seoStatus: SeoStatus.OPTIMIZED,
      seoScore: 100,
    },
    {
      title: 'Chronos 40mm Guilloché Chronograph',
      slug: 'chronos-40mm-guilloche-chronograph',
      categorySlug: 'horology',
      price: 1850,
      compareAtPrice: 2100,
      stock: 4,
      sku: 'AUR-HOR-14',
      gtin: '0890142001144',
      brand: 'Aurelia Horology',
      thumbnailUrl: '/uploads/products/prod-chronograph.webp',
      thumbnailAlt: null,
      images: [{ url: '/uploads/products/prod-chronograph.webp', alt: '' }],
      shortDescription: null,
      description:
        'Multi-register mechanical chronograph featuring a silver guilloché dial, gilt baton hands, and day-date subdials.',
      specifications: { Diameter: '40 mm', Dial: 'Silver guilloché' },
      highlights: [],
      useCases: [],
      faqs: [],
      metaTitle: null,
      metaDescription: null,
      focusKeyword: null,
      keywords: [],
      seoStatus: SeoStatus.PENDING,
      seoScore: null,
    },
    {
      title: 'Scriptor Fluted Brass Fountain Pen',
      slug: 'scriptor-fluted-brass-fountain-pen',
      categorySlug: 'desk-architecture',
      price: 195,
      compareAtPrice: null,
      stock: 25,
      sku: 'AUR-DSK-15',
      gtin: '0890142001151',
      brand: 'Aurelia Atelier',
      thumbnailUrl: '/uploads/products/prod-fountain-pen.webp',
      thumbnailAlt: null,
      images: [{ url: '/uploads/products/prod-fountain-pen.webp', alt: '' }],
      shortDescription: null,
      description:
        'Machined from solid fluted brass with an engraved German Iridium-point medium nib for correspondence and sketching.',
      specifications: { Barrel: 'Fluted brass', Nib: 'German Iridium M' },
      highlights: [],
      useCases: [],
      faqs: [],
      metaTitle: null,
      metaDescription: null,
      focusKeyword: null,
      keywords: [],
      seoStatus: SeoStatus.NEEDS_REVIEW,
      seoScore: null,
    },
    {
      title: 'Santal & Cedar Apothecary Reed Diffuser',
      slug: 'santal-cedar-apothecary-reed-diffuser',
      categorySlug: 'leather-home',
      price: 110,
      compareAtPrice: null,
      stock: 32,
      sku: 'AUR-HOM-16',
      gtin: '0890142001168',
      brand: 'Aurelia Atelier',
      thumbnailUrl: '/uploads/products/prod-diffuser.webp',
      thumbnailAlt: null,
      images: [{ url: '/uploads/products/prod-diffuser.webp', alt: '' }],
      shortDescription: null,
      description:
        'Slow-evaporating botanical room fragrance blending Australian sandalwood, Atlas cedar, and crushed cardamom.',
      specifications: { Volume: '200 ml', Notes: 'Sandalwood, Cedar, Cardamom' },
      highlights: [],
      useCases: [],
      faqs: [],
      metaTitle: null,
      metaDescription: null,
      focusKeyword: null,
      keywords: [],
      seoStatus: SeoStatus.PENDING,
      seoScore: null,
    },
  ];

  // Append 984 deterministic catalog products (16 flagship + 984 generated = 1,000 products)
  const SERIES_NAMES = [
    'Aether', 'Calyx', 'Meridian', 'Vesper', 'Monolith', 'Solstice',
    'Kuro', 'Verona', 'Nautilus', 'Obelisk', 'Lumen', 'Orbis',
    'Tactile', 'Cadence', 'Atrium', 'Helios', 'Kanso', 'Sable',
    'Forma', 'Valen', 'Arcadia', 'Prisma', 'Nordic', 'Serein',
  ];
  const FINISHES = [
    'Obsidian Anodized', 'Brushed Brass', 'Honed Travertine', 'Smoked Walnut',
    'Bead-Blasted Titanium', 'Alabaster Glass', 'Matte Onyx', 'Espresso Saddle Leather',
    'Raw Bronze', 'Champagne Steel', 'Glazed Stoneware', 'Carrara Marble',
  ];
  const EDITIONS = ['I', 'II', 'III', 'IV', 'S', 'Pro', 'Studio', 'Reserve', 'Atelier'];
  const CATEGORY_GENERATORS = [
    {
      categorySlug: 'audio-acoustics',
      skuPrefix: 'AUD',
      brand: 'Aurelia Acoustics',
      minPrice: 290,
      maxPrice: 2450,
      images: ['/uploads/products/prod-speaker.webp', '/uploads/products/prod-headphones.webp', '/uploads/products/prod-turntable.webp'],
      archetypes: ['Reference Speaker', 'Acoustic Monitor', 'Planar Headphones', 'Belt-Drive Turntable'],
      keywords: ['architectural wireless speaker', 'reference studio monitor', 'audiophile planar headphones', 'precision belt-drive turntable'],
    },
    {
      categorySlug: 'architectural-lighting',
      skuPrefix: 'LGT',
      brand: 'Aurelia Atelier',
      minPrice: 180,
      maxPrice: 1290,
      images: ['/uploads/products/prod-lamp.webp', '/uploads/products/prod-floor-lamp.webp', '/uploads/products/prod-wall-sconce.webp'],
      archetypes: ['Cordless Table Lamp', 'Architectural Floor Lamp', 'Sculptural Wall Sconce', 'Desk Luminaire'],
      keywords: ['cordless alabaster table lamp', 'architectural brass floor lamp', 'minimalist wall sconce', 'circadian task luminaire'],
    },
    {
      categorySlug: 'coffee-ritual',
      skuPrefix: 'COF',
      brand: 'Aurelia Atelier',
      minPrice: 65,
      maxPrice: 1890,
      images: ['/uploads/products/prod-kettle.webp', '/uploads/products/prod-espresso.webp', '/uploads/products/prod-ceramic-mug.webp'],
      archetypes: ['PID Pour-Over Kettle', 'Dual-Boiler Espresso', 'Stoneware Cup Set', 'Dosing Carafe'],
      keywords: ['pid gooseneck pour over kettle', 'artisan home espresso machine', 'handmade stoneware coffee mug', 'specialty coffee ritual tools'],
    },
    {
      categorySlug: 'horology',
      skuPrefix: 'HOR',
      brand: 'Aurelia Horology',
      minPrice: 680,
      maxPrice: 3850,
      images: ['/uploads/products/prod-watch.webp', '/uploads/products/prod-chronograph.webp'],
      archetypes: ['38mm Automatic Watch', '40mm Chronograph', 'Field Chronometer', 'GMT Dress Timepiece'],
      keywords: ['titanium automatic dress watch', 'swiss mechanical chronograph watch', 'sapphire crystal dress timepiece', 'limited edition mechanical watch'],
    },
    {
      categorySlug: 'desk-architecture',
      skuPrefix: 'DSK',
      brand: 'Aurelia Atelier',
      minPrice: 95,
      maxPrice: 640,
      images: ['/uploads/products/prod-desk-tray.webp', '/uploads/products/prod-fountain-pen.webp'],
      archetypes: ['Architectural Valet Tray', 'Machined Fountain Pen', 'Monolith Pen Rest', 'Modular Desk Anchor'],
      keywords: ['travertine desk valet tray', 'machined brass fountain pen', 'minimalist workspace organizer', 'architectural desk accessory'],
    },
    {
      categorySlug: 'leather-home',
      skuPrefix: 'LTH',
      brand: 'Aurelia Atelier',
      minPrice: 85,
      maxPrice: 1150,
      images: ['/uploads/products/prod-tote.webp', '/uploads/products/prod-candle.webp', '/uploads/products/prod-diffuser.webp'],
      archetypes: ['Weekender Tote', 'Botanical Candle', 'Reed Diffuser', 'Architectural Carryall'],
      keywords: ['full grain leather weekender tote', 'hinoki wood botanical candle', 'sandalwood reed room diffuser', 'luxury vegetable tanned leather bag'],
    },
  ];

  const GENERATED_COUNT = 984;
  for (let i = 0; i < GENERATED_COUNT; i += 1) {
    const id = 1017 + i;
    const catIdx = i % CATEGORY_GENERATORS.length;
    const tpl = CATEGORY_GENERATORS[catIdx];
    const series = SERIES_NAMES[(i * 7 + catIdx * 3) % SERIES_NAMES.length];
    const finish = FINISHES[(i * 5 + catIdx) % FINISHES.length];
    const archIdx = (i * 3 + Math.floor(i / 6)) % tpl.archetypes.length;
    const archetype = tpl.archetypes[archIdx];
    const edition = EDITIONS[Math.floor(i / 18) % EDITIONS.length];
    const imgUrl = tpl.images[(i + Math.floor(i / 12)) % tpl.images.length];

    const title = `${series} ${finish} ${archetype} (${edition})`;
    const slugBase = `${series}-${finish}-${archetype}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const slug = `${slugBase}-${id}`;

    const priceFactor = ((i * 37 + 13) % 100) / 100;
    const price =
      Math.round((tpl.minPrice + (tpl.maxPrice - tpl.minPrice) * priceFactor) / 5) * 5;
    const compareAtPrice = i % 4 === 0 ? Math.round((price * 1.15) / 5) * 5 : null;
    const stock = i % 20 === 19 ? 0 : 4 + ((i * 11) % 45);
    const bucket = i % 20;
    const seoStatus =
      bucket <= 8
        ? SeoStatus.OPTIMIZED
        : bucket <= 15
          ? SeoStatus.PENDING
          : bucket <= 18
            ? SeoStatus.NEEDS_REVIEW
            : SeoStatus.LOCKED;

    const isComplete =
      seoStatus === SeoStatus.OPTIMIZED || seoStatus === SeoStatus.LOCKED;
    const isNeedsReview = seoStatus === SeoStatus.NEEDS_REVIEW;
    const focusKeyword = tpl.keywords[archIdx % tpl.keywords.length];
    const description = `Architectural ${archetype.toLowerCase()} from the ${series} ${edition} series, finished in ${finish.toLowerCase()} for enduring daily poise.`;
    const shortDescription = `${series} ${edition} ${archetype.toLowerCase()} crafted in ${finish.toLowerCase()} by ${tpl.brand}.`;
    const rawMetaTitle = `${title} | ${tpl.brand}`;
    const metaTitle = isComplete
      ? rawMetaTitle.length > 70
        ? `${title.slice(0, Math.max(18, 67 - tpl.brand.length)).trim()} | ${tpl.brand}`
        : rawMetaTitle
      : isNeedsReview
        ? `${series} ${archetype}`.slice(0, 24)
        : null;
    const metaDescription = isComplete
      ? `${description} Crafted in small batches by ${tpl.brand} with 2-year warranty.`.slice(0, 168)
      : null;

    productSeeds.push({
      title,
      slug,
      categorySlug: tpl.categorySlug,
      price,
      compareAtPrice,
      stock,
      sku: `AUR-${tpl.skuPrefix}-${String(id).padStart(4, '0')}`,
      gtin: `0890143${String(id).padStart(6, '0')}`,
      brand: tpl.brand,
      thumbnailUrl: imgUrl,
      thumbnailAlt: isComplete || isNeedsReview ? `${title} studio view` : null,
      images: [
        {
          url: imgUrl,
          alt: isComplete || isNeedsReview ? `${title} front elevation` : '',
        },
      ],
      shortDescription: isComplete || isNeedsReview ? shortDescription : null,
      description,
      specifications: {
        Finish: finish,
        Series: `${series} ${edition}`,
      },
      highlights: isComplete
        ? [
            `Hand-finished ${finish.toLowerCase()} silhouette from the ${series} studio line`,
            `Backed by Aurelia 2-year atelier craftsmanship warranty`,
          ]
        : [],
      useCases: isComplete
        ? [`Design-led interiors & architectural spaces`]
        : [],
      faqs: isComplete
        ? [
            {
              question: `What warranty applies to ${series} ${archetype}?`,
              answer: `Every ${series} ${edition} piece includes Aurelia's 2-year craftsmanship coverage.`,
            },
          ]
        : [],
      metaTitle,
      metaDescription,
      focusKeyword: isComplete || isNeedsReview ? focusKeyword : null,
      keywords: isComplete
        ? [focusKeyword, finish.toLowerCase(), tpl.brand.toLowerCase()]
        : [],
      seoStatus,
      seoScore: isComplete ? 100 : null,
    });
  }

  const existingProducts = await productRepo.find({ select: ['id', 'slug'] });
  const existingBySlug = new Map(existingProducts.map((p) => [p.slug, p]));
  const toInsert: ProductEntity[] = [];

  for (const seed of productSeeds) {
    if (!existingBySlug.has(seed.slug)) {
      const category = categoryBySlug.get(seed.categorySlug) ?? null;
      toInsert.push(
        productRepo.create({
          title: seed.title,
          slug: seed.slug,
          description: seed.description,
          shortDescription: seed.shortDescription,
          price: seed.price,
          compareAtPrice: seed.compareAtPrice,
          currency: 'USD',
          stock: seed.stock,
          sku: seed.sku,
          gtin: seed.gtin,
          brand: seed.brand,
          condition: ProductCondition.NEW,
          isActive: true,
          thumbnailUrl: seed.thumbnailUrl,
          thumbnailAlt: seed.thumbnailAlt,
          images: seed.images,
          specifications: seed.specifications,
          highlights: seed.highlights,
          useCases: seed.useCases,
          faqs: seed.faqs,
          metaTitle: seed.metaTitle,
          metaDescription: seed.metaDescription,
          focusKeyword: seed.focusKeyword,
          keywords: seed.keywords,
          seoStatus: seed.seoStatus,
          seoScore: seed.seoScore,
          seoLastOptimizedAt:
            seed.seoStatus === SeoStatus.OPTIMIZED ||
            seed.seoStatus === SeoStatus.LOCKED
              ? new Date()
              : null,
          targetLocale: 'en-US',
          targetCountry: 'US',
          h1Title: seed.title,
          category,
          creator: adminUser,
        }),
      );
    }
  }

  const savedProducts: ProductEntity[] = [];
  if (toInsert.length > 0) {
    const inserted = await productRepo.save(toInsert, { chunk: 100 });
    savedProducts.push(...inserted);
    console.log(
      `Seeded ${inserted.length} new products (catalog target: ${productSeeds.length}).`,
    );
  } else {
    console.log(`Catalog already populated (${existingProducts.length} products found).`);
  }

  // 4. Seed sample reviews if none exist
  const reviewCount = await reviewRepo.count();
  const fullProducts = await productRepo.find({
    order: { id: 'ASC' },
    take: 6,
  });
  if (reviewCount === 0 && fullProducts[0]) {
    await reviewRepo.save(
      reviewRepo.create({
        rating: 5,
        comment:
          'Warm, effortless soundstage that fills our loft. The solid brass volume ring feels extraordinary.',
        product: fullProducts[0],
        user: customerUser,
      }),
    );
    if (fullProducts[1]) {
      await reviewRepo.save(
        reviewRepo.create({
          rating: 5,
          comment:
            'Cordless alabaster glow and solid satin brass weight make this an instant dining table centerpiece.',
          product: fullProducts[1],
          user: secondCustomer,
        }),
      );
    }
  }

  // 5. Seed initial orders & payments if none exist
  const existingOrdersCount = await orderRepo.count();
  if (existingOrdersCount === 0 && fullProducts.length >= 4) {
    const orderDefinitions = [
      {
        user: customerUser,
        status: OrderStatus.DELIVERED,
        paymentMethod: PaymentMethod.CARD,
        paymentStatus: PaymentStatus.PAID,
        txRef: 'AUR-LIVE-TX-1001',
        address: {
          recipientName: 'Julian Vance',
          phone: '+45 33 14 28 90',
          street: 'Bredgade 45',
          city: 'Copenhagen',
          state: null,
          country: 'Denmark',
          postalCode: '1260',
        },
        lines: [
          { prod: fullProducts[0], qty: 1 },
          { prod: fullProducts[1], qty: 2 },
        ],
      },
      {
        user: secondCustomer,
        status: OrderStatus.SHIPPED,
        paymentMethod: PaymentMethod.CARD,
        paymentStatus: PaymentStatus.PAID,
        txRef: 'AUR-LIVE-TX-1002',
        address: {
          recipientName: 'Tarek Al-Mansour',
          phone: '+966 50 482 1900',
          street: 'Olaya Boulevard 18',
          city: 'Riyadh',
          state: 'Riyadh',
          country: 'Saudi Arabia',
          postalCode: '12214',
        },
        lines: [{ prod: fullProducts[2], qty: 1 }],
      },
      {
        user: secondCustomer,
        status: OrderStatus.PROCESSING,
        paymentMethod: PaymentMethod.CARD,
        paymentStatus: PaymentStatus.PAID,
        txRef: 'AUR-LIVE-TX-1003',
        address: {
          recipientName: 'Tarek Al-Mansour',
          phone: '+966 50 482 1900',
          street: 'Olaya Boulevard 18',
          city: 'Riyadh',
          state: 'Riyadh',
          country: 'Saudi Arabia',
          postalCode: '12214',
        },
        lines: [{ prod: fullProducts[3], qty: 1 }],
      },
    ];

    for (const def of orderDefinitions) {
      const totalAmount = def.lines.reduce(
        (sum, l) => sum + Number(l.prod.price) * l.qty,
        0,
      );
      const savedOrder = await orderRepo.save(
        orderRepo.create({
          user: def.user,
          status: def.status,
          totalAmount,
          paymentMethod: def.paymentMethod,
          paymentStatus: def.paymentStatus,
          shippingAddress: def.address,
          notes: null,
          items: def.lines.map((l) => ({
            product: l.prod,
            productTitle: l.prod.title,
            unitPrice: Number(l.prod.price),
            quantity: l.qty,
          })),
        }),
      );
      await paymentRepo.save(
        paymentRepo.create({
          order: savedOrder,
          user: def.user,
          method: def.paymentMethod,
          status: def.paymentStatus,
          amount: totalAmount,
          currency: 'USD',
          transactionRef: def.txRef,
          paidAt:
            def.paymentStatus === PaymentStatus.PAID ? new Date() : null,
        }),
      );
    }
    console.log('Seeded 3 verified orders and payments.');
  }

  const [finalUsers, finalCats, finalProds, finalOrders] = await Promise.all([
    userRepo.count(),
    categoryRepo.count(),
    productRepo.count(),
    orderRepo.count(),
  ]);
  console.log(
    `Aurelia seed completed: ${finalUsers} users, ${finalCats} categories, ${finalProds} products, ${finalOrders} orders.`,
  );
  await dataSource.destroy();
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
