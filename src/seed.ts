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
import { ProductCondition, SeoStatus, roles } from './utils/enums';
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

  // 1. Seed Users (Admin, Trader, Customer)
  const ensureUser = async (
    email: string,
    name: string,
    userType: roles,
    rawPassword: string,
  ) => {
    const existing = await userRepo.findOne({ where: { email } });
    if (existing) return existing;
    const password = await hashPassword(rawPassword);
    return userRepo.save(
      userRepo.create({
        email,
        name,
        userType,
        password,
        isAccountVerified: true,
        profileCompleted: true,
      }),
    );
  };

  const adminUser = await ensureUser(
    'admin@aurelia.store',
    'Aurelia Admin',
    roles.ADMIN,
    'AureliaAdmin123!',
  );
  await ensureUser(
    'trader@aurelia.store',
    'Atelier Merchandiser',
    roles.TRADER,
    'AureliaTrader123!',
  );
  const customerUser = await ensureUser(
    'customer@aurelia.store',
    'Julian Vance',
    roles.CUSTOMER,
    'AureliaClient123!',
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

  // 3. Seed 8 Flagship Products (4 already optimized, 4 PENDING for the SEO Bot to optimize!)
  const productSeeds = [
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
  ];

  const savedProducts: ProductEntity[] = [];
  for (const seed of productSeeds) {
    let existing = await productRepo.findOne({ where: { slug: seed.slug } });
    if (!existing) {
      const category = categoryBySlug.get(seed.categorySlug) ?? null;
      existing = await productRepo.save(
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
            seed.seoStatus === SeoStatus.OPTIMIZED ? new Date() : null,
          targetLocale: 'en-US',
          targetCountry: 'US',
          h1Title: seed.title,
          category,
          creator: adminUser,
        }),
      );
      console.log(`Seeded product: ${existing.title} (${existing.seoStatus})`);
    }
    savedProducts.push(existing);
  }

  // 4. Seed sample reviews if none exist
  const reviewCount = await reviewRepo.count();
  if (reviewCount === 0 && savedProducts[0]) {
    await reviewRepo.save(
      reviewRepo.create({
        rating: 5,
        comment:
          'Warm, effortless soundstage that fills our loft. The solid brass volume ring feels extraordinary.',
        product: savedProducts[0],
        user: customerUser,
      }),
    );
    if (savedProducts[1]) {
      await reviewRepo.save(
        reviewRepo.create({
          rating: 5,
          comment:
            'Cordless alabaster glow and solid satin brass weight make this an instant dining table centerpiece.',
          product: savedProducts[1],
          user: customerUser,
        }),
      );
    }
  }

  console.log('Aurelia seed completed successfully.');
  await dataSource.destroy();
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
