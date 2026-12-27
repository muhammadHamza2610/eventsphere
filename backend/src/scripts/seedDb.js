import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import { env } from '../config/env.js';
import { buildSignedQrPayload, generateQrDataUrl } from '../services/qrService.js';
import { generateSeatsForEvent } from '../services/seatService.js';
import { generateBookingRef, generateTicketCode, generateToken, slugify, toMysqlDateTime } from '../utils/helpers.js';

function addDays(base, days) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const now = new Date();

async function seedDatabase() {
  const conn = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    charset: 'utf8mb4',
    decimalNumbers: true,
  });

  try {
    console.log('[DB Seed] Starting EventSphere seed...');

    // Check if already seeded
    const [existingUsers] = await conn.execute('SELECT COUNT(*) AS cnt FROM users');
    if (existingUsers[0].cnt > 0 && !process.argv.includes('--force')) {
      console.log('[DB Seed] Database already contains users. Skipping seed (pass --force to re-seed missing records safely).');
      return;
    }

    const demoPassword = process.env.SEED_DEMO_PASSWORD || 'EventSphere@2026!';
    const passHash = await bcrypt.hash(demoPassword, 10);

    // 1. Users (4 role accounts + extra organizers & attendees)
    const usersData = [
      { full_name: 'Hamza Tariq (Admin)', email: 'admin@eventsphere.pk', phone: '+92 300 1000001', role: 'super_admin', city: 'Lahore' },
      { full_name: 'Areeba Siddiqui', email: 'organizer@eventsphere.pk', phone: '+92 300 2000002', role: 'organizer', city: 'Karachi', org: 'Indus Live Experiences' },
      { full_name: 'Bilal Mahmood', email: 'techorg@eventsphere.pk', phone: '+92 300 2000003', role: 'organizer', city: 'Islamabad', org: 'NexTech Pakistan' },
      { full_name: 'Sana Farooq', email: 'artsorg@eventsphere.pk', phone: '+92 300 2000004', role: 'organizer', city: 'Lahore', org: 'Heritage Cultural Collective' },
      { full_name: 'Usman Ahmed', email: 'attendee@eventsphere.pk', phone: '+92 301 3000005', role: 'attendee', city: 'Lahore' },
      { full_name: 'Zainab Malik', email: 'zainab@example.pk', phone: '+92 302 3000006', role: 'attendee', city: 'Islamabad' },
      { full_name: 'Hassan Raza', email: 'hassan@example.pk', phone: '+92 303 3000007', role: 'attendee', city: 'Karachi' },
      { full_name: 'Ayesha Kamran', email: 'ayesha@example.pk', phone: '+92 304 3000008', role: 'attendee', city: 'Rawalpindi' },
      { full_name: 'Fahad Qureshi', email: 'staff@eventsphere.pk', phone: '+92 305 4000009', role: 'staff', city: 'Lahore' },
    ];

    const userIds = {};
    for (const u of usersData) {
      await conn.execute(
        `INSERT INTO users (full_name, email, phone, password_hash, role, status, email_verified)
         VALUES (?, ?, ?, ?, ?, 'active', 1)
         ON DUPLICATE KEY UPDATE full_name = VALUES(full_name)`,
        [u.full_name, u.email, u.phone, passHash, u.role]
      );
      const [uRow] = await conn.execute('SELECT id FROM users WHERE email = ?', [u.email]);
      const uid = uRow[0].id;
      userIds[u.email] = uid;

      await conn.execute(
        `INSERT INTO user_profiles (user_id, city, country, bio) VALUES (?, ?, 'Pakistan', ?)
         ON DUPLICATE KEY UPDATE city = VALUES(city)`,
        [uid, u.city, `${u.role.replace('_', ' ')} on EventSphere.`]
      );
      await conn.execute('INSERT IGNORE INTO wishlists (user_id, name) VALUES (?, ?)', [uid, 'Saved Events']);

      if (u.role === 'organizer') {
        await conn.execute(
          `INSERT INTO organizer_profiles (user_id, organization_name, slug, description, contact_email, contact_phone, city, verification_status, verified_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', NOW())
           ON DUPLICATE KEY UPDATE organization_name = VALUES(organization_name)`,
          [uid, u.org, slugify(u.org), `${u.org} curates flagship live events and conferences across Pakistan.`, u.email, u.phone, u.city]
        );
      }
    }

    // 2. Categories (10 required categories)
    const categories = [
      { name: 'Technology', slug: 'technology', icon: 'Cpu', color: '#4338CA', desc: 'AI, cloud, developer summits & hackathons', order: 1 },
      { name: 'Education', slug: 'education', icon: 'GraduationCap', color: '#2563EB', desc: 'University fairs, lectures & academic forums', order: 2 },
      { name: 'Music', slug: 'music', icon: 'Music', color: '#9333EA', desc: 'Concerts, qawwali nights & live festivals', order: 3 },
      { name: 'Business', slug: 'business', icon: 'Briefcase', color: '#0891B2', desc: 'Startup pitch nights, fintech & leadership', order: 4 },
      { name: 'Sports', slug: 'sports', icon: 'Trophy', color: '#16A34A', desc: 'Marathons, cricket leagues & esports', order: 5 },
      { name: 'Entertainment', slug: 'entertainment', icon: 'Sparkles', color: '#E11D48', desc: 'Comedy specials, cinema & cultural galas', order: 6 },
      { name: 'Workshops', slug: 'workshops', icon: 'Wrench', color: '#D97706', desc: 'Hands-on labs, design & coding bootcamps', order: 7 },
      { name: 'Conferences', slug: 'conferences', icon: 'Users', color: '#0F766E', desc: 'Keynotes, industry panels & networking', order: 8 },
      { name: 'Exhibitions', slug: 'exhibitions', icon: 'Frame', color: '#7C3AED', desc: 'Art shows, trade expos & book fairs', order: 9 },
      { name: 'Others', slug: 'others', icon: 'Calendar', color: '#475569', desc: 'Community meetups, charity & food fests', order: 10 },
    ];

    const catIds = {};
    for (const c of categories) {
      await conn.execute(
        `INSERT INTO event_categories (name, slug, description, icon, color, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE color = VALUES(color)`,
        [c.name, c.slug, c.desc, c.icon, c.color, c.order]
      );
      const [cRow] = await conn.execute('SELECT id FROM event_categories WHERE slug = ?', [c.slug]);
      catIds[c.slug] = cRow[0].id;
    }

    // 3. Platform Settings
    const settings = [
      ['platform_name', 'EventSphere', 'general', 'Public platform name'],
      ['tagline', 'Discover. Book. Experience.', 'general', 'Brand tagline'],
      ['contact_email', 'support@eventsphere.pk', 'contact', 'Support email address'],
      ['contact_phone', '+92 42 3578 9000', 'contact', 'Support helpline'],
      ['currency', 'PKR', 'payments', 'Default display currency'],
      ['commission_percent', '2.5', 'payments', 'Platform service fee percentage'],
      ['tax_percent', '0', 'payments', 'Tax percentage applied at checkout'],
      ['smtp_enabled', 'false', 'email', 'Enable live SMTP delivery'],
    ];
    for (const [k, v, g, d] of settings) {
      await conn.execute(
        `INSERT INTO platform_settings (setting_key, setting_value, setting_group, description)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE description = VALUES(description)`,
        [k, v, g, d]
      );
    }

    // 4. 22 Realistic Events across Pakistan
    const orgIndus = userIds['organizer@eventsphere.pk'];
    const orgTech = userIds['techorg@eventsphere.pk'];
    const orgArts = userIds['artsorg@eventsphere.pk'];

    const eventsList = [
      {
        title: 'Pakistan AI & Cloud Summit 2027',
        slug: 'pakistan-ai-cloud-summit-2027',
        category: 'technology',
        org: orgTech,
        banner: '/uploads/events/tech-summit.jpg',
        city: 'Islamabad',
        venue: 'Jinnah Convention Centre',
        address: 'Constitution Avenue, Sector G-5, Islamabad',
        daysOffset: 14,
        start: '09:30:00',
        end: '17:30:00',
        capacity: 1200,
        featured: 1,
        trending: 1,
        seating: 1,
        rows: 6,
        cols: 10,
        short: 'Flagship conference uniting AI engineers, cloud architects, and startup founders from across South Asia.',
        tickets: [
          { name: 'Early Bird', price: 1500, qty: 200, color: '#06B6D4' },
          { name: 'Standard', price: 3000, qty: 500, color: '#2563EB' },
          { name: 'VIP', price: 7500, qty: 120, color: '#4338CA' },
        ],
      },
      {
        title: 'Lahore Sufi & Symphony Night',
        slug: 'lahore-sufi-symphony-night',
        category: 'music',
        org: orgArts,
        banner: '/uploads/events/music-concert.jpg',
        city: 'Lahore',
        venue: 'Alhamra Arts Council Hall 1',
        address: '68 Shahrah-e-Quaid-e-Azam, The Mall, Lahore',
        daysOffset: 18,
        start: '19:00:00',
        end: '22:30:00',
        capacity: 800,
        featured: 1,
        trending: 1,
        seating: 1,
        rows: 6,
        cols: 10,
        short: 'An unforgettable evening blending classical qawwali ensembles with contemporary orchestral soundscapes.',
        tickets: [
          { name: 'General Admission', price: 2000, qty: 350, color: '#9333EA' },
          { name: 'Standard', price: 3500, qty: 250, color: '#2563EB' },
          { name: 'VIP', price: 6500, qty: 100, color: '#4338CA' },
        ],
      },
      {
        title: 'Karachi Startup & Fintech Expo',
        slug: 'karachi-startup-fintech-expo',
        category: 'business',
        org: orgIndus,
        banner: '/uploads/events/business-expo.jpg',
        city: 'Karachi',
        venue: 'Expo Centre Karachi Hall 3',
        address: 'University Road, Gulshan-e-Iqbal, Karachi',
        daysOffset: 22,
        start: '10:00:00',
        end: '18:00:00',
        capacity: 1500,
        featured: 1,
        trending: 1,
        seating: 0,
        short: 'Connect with venture capitalists, banking leaders, and 100+ exhibiting startups shaping digital commerce.',
        tickets: [
          { name: 'General Admission', price: 1000, qty: 800, color: '#0891B2' },
          { name: 'Executive Pass', price: 4500, qty: 200, color: '#4338CA' },
        ],
      },
      {
        title: 'Full-Stack React & Node Bootcamp',
        slug: 'full-stack-react-node-bootcamp',
        category: 'workshops',
        org: orgTech,
        banner: '/uploads/events/workshop-lab.jpg',
        city: 'Lahore',
        venue: 'Arfa Software Technology Park Auditorium',
        address: 'Ferozepur Road, Model Town, Lahore',
        daysOffset: 10,
        start: '10:00:00',
        end: '16:00:00',
        capacity: 160,
        featured: 1,
        trending: 1,
        seating: 0,
        short: 'Hands-on intensive lab covering TypeScript, REST API architecture, MySQL transactions, and live cloud deployment.',
        tickets: [
          { name: 'Student Pass', price: 800, qty: 80, color: '#16A34A' },
          { name: 'Standard', price: 2200, qty: 60, color: '#D97706' },
          { name: 'VIP Mentorship', price: 4500, qty: 20, color: '#4338CA' },
        ],
      },
      {
        title: 'Margalla Half Marathon 2027',
        slug: 'margalla-half-marathon-2027',
        category: 'sports',
        org: orgIndus,
        banner: '/uploads/events/sports-arena.jpg',
        city: 'Islamabad',
        venue: 'F-9 Fatima Jinnah Park Gate 1',
        address: 'Sector F-9, Islamabad',
        daysOffset: 28,
        start: '06:00:00',
        end: '11:00:00',
        capacity: 2500,
        featured: 1,
        trending: 1,
        seating: 0,
        short: 'Join thousands of runners along Islamabad’s scenic foothills with timed 5K, 10K, and 21K routes.',
        tickets: [
          { name: '5K Fun Run', price: 1200, qty: 1000, color: '#16A34A' },
          { name: '10K Challenge', price: 1800, qty: 800, color: '#2563EB' },
          { name: '21K Half Marathon', price: 2800, qty: 500, color: '#4338CA' },
        ],
      },
      {
        title: 'Modern Design & Art Biennale',
        slug: 'modern-design-art-biennale',
        category: 'exhibitions',
        org: orgArts,
        banner: '/uploads/events/art-exhibition.jpg',
        city: 'Karachi',
        venue: 'Frere Hall Exhibition Gardens',
        address: 'Fatima Jinnah Road, Civil Lines, Karachi',
        daysOffset: 31,
        start: '11:00:00',
        end: '20:00:00',
        capacity: 900,
        featured: 1,
        trending: 0,
        seating: 0,
        short: 'Curated contemporary installations, digital sculpture, and architectural showcases from 60+ artists.',
        tickets: [
          { name: 'Day Pass', price: 600, qty: 600, color: '#7C3AED' },
          { name: 'Collector Preview', price: 3000, qty: 100, color: '#4338CA' },
        ],
      },
      {
        title: 'National University Innovation Fair',
        slug: 'national-university-innovation-fair',
        category: 'education',
        org: orgTech,
        banner: '/uploads/events/conference-hall.jpg',
        city: 'Islamabad',
        venue: 'NUST H-12 Main Auditorium',
        address: 'H-12 Campus, Islamabad',
        daysOffset: 16,
        start: '09:00:00',
        end: '16:30:00',
        capacity: 600,
        featured: 0,
        trending: 1,
        seating: 0,
        short: 'Final-year engineering showcases, robotics demos, and scholarship guidance panels.',
        tickets: [
          { name: 'Free Student Entry', price: 0, qty: 400, color: '#16A34A' },
          { name: 'Industry Visitor', price: 1000, qty: 150, color: '#2563EB' },
        ],
      },
      {
        title: 'Stand-Up Comedy Gala: Live in Lahore',
        slug: 'stand-up-comedy-gala-lahore',
        category: 'entertainment',
        org: orgIndus,
        banner: '/uploads/events/music-concert.jpg',
        city: 'Lahore',
        venue: 'Royal Palm Ballroom',
        address: '52 Canal Bank Road, Lahore',
        daysOffset: 12,
        start: '20:00:00',
        end: '22:45:00',
        capacity: 450,
        featured: 0,
        trending: 1,
        seating: 1,
        rows: 5,
        cols: 10,
        short: 'Top touring comedians take the stage for a sharp, clean, laugh-out-loud evening.',
        tickets: [
          { name: 'Standard', price: 2500, qty: 300, color: '#E11D48' },
          { name: 'VIP Front Row', price: 5000, qty: 100, color: '#4338CA' },
        ],
      },
      {
        title: 'Cybersecurity & Ethical Hacking Forum',
        slug: 'cybersecurity-ethical-hacking-forum',
        category: 'technology',
        org: orgTech,
        banner: '/uploads/events/tech-summit.jpg',
        city: 'Karachi',
        venue: 'Marriott Hotel Grand Ballroom',
        address: '9 Abdullah Haroon Road, Karachi',
        daysOffset: 35,
        start: '09:30:00',
        end: '17:00:00',
        capacity: 500,
        featured: 0,
        trending: 0,
        seating: 0,
        short: 'Deep dives on zero-trust architecture, cloud threat hunting, and live CTF competitions.',
        tickets: [
          { name: 'Early Bird', price: 1800, qty: 150, color: '#06B6D4' },
          { name: 'Professional', price: 4000, qty: 250, color: '#4338CA' },
        ],
      },
      {
        title: 'Annual Leadership & HR Conference',
        slug: 'annual-leadership-hr-conference',
        category: 'conferences',
        org: orgIndus,
        banner: '/uploads/events/conference-hall.jpg',
        city: 'Lahore',
        venue: 'Pearl Continental Crystal Hall',
        address: 'Shahrah-e-Quaid-e-Azam, Lahore',
        daysOffset: 40,
        start: '09:00:00',
        end: '17:30:00',
        capacity: 700,
        featured: 0,
        trending: 0,
        seating: 0,
        short: 'Executive sessions on hybrid work culture, talent retention, and AI-assisted HR operations.',
        tickets: [
          { name: 'Delegate', price: 3500, qty: 450, color: '#0F766E' },
          { name: 'VIP Table Seat', price: 8000, qty: 100, color: '#4338CA' },
        ],
      },
      {
        title: 'Faisalabad Textile & Trade Expo',
        slug: 'faisalabad-textile-trade-expo',
        category: 'exhibitions',
        org: orgIndus,
        banner: '/uploads/events/business-expo.jpg',
        city: 'Faisalabad',
        venue: 'Serena Hotel Convention Wing',
        address: 'Club Road, Faisalabad',
        daysOffset: 44,
        start: '10:00:00',
        end: '19:00:00',
        capacity: 1000,
        featured: 0,
        trending: 0,
        seating: 0,
        short: 'Showcasing sustainable apparel manufacturing, export tech, and B2B buyer matchmaking.',
        tickets: [
          { name: 'Visitor Pass', price: 500, qty: 700, color: '#7C3AED' },
          { name: 'Buyer Lounge', price: 2500, qty: 150, color: '#4338CA' },
        ],
      },
      {
        title: 'Multan Heritage & Crafts Festival',
        slug: 'multan-heritage-crafts-festival',
        category: 'others',
        org: orgArts,
        banner: '/uploads/events/art-exhibition.jpg',
        city: 'Multan',
        venue: 'Qila Kohna Qasim Bagh Grounds',
        address: 'Fort Road, Multan',
        daysOffset: 26,
        start: '12:00:00',
        end: '21:00:00',
        capacity: 1400,
        featured: 0,
        trending: 0,
        seating: 0,
        short: 'Celebrate blue pottery, artisanal textiles, regional cuisine, and folk performances.',
        tickets: [
          { name: 'General Admission', price: 400, qty: 1000, color: '#475569' },
          { name: 'Family Pack', price: 1500, qty: 200, color: '#06B6D4' },
        ],
      },
      {
        title: 'UI/UX Product Design Masterclass',
        slug: 'ui-ux-product-design-masterclass',
        category: 'workshops',
        org: orgTech,
        banner: '/uploads/events/workshop-lab.jpg',
        city: 'Karachi',
        venue: 'NIC Karachi Auditorium',
        address: 'NED University, University Road, Karachi',
        daysOffset: 20,
        start: '14:00:00',
        end: '18:30:00',
        capacity: 120,
        featured: 0,
        trending: 0,
        seating: 0,
        short: 'Craft SaaS design systems, accessible components, and interactive prototypes in Figma.',
        tickets: [
          { name: 'Standard', price: 1500, qty: 90, color: '#D97706' },
          { name: 'Portfolio Review', price: 3000, qty: 30, color: '#4338CA' },
        ],
      },
      {
        title: 'Peshawar Tech & Entrepreneurship Day',
        slug: 'peshawar-tech-entrepreneurship-day',
        category: 'business',
        org: orgTech,
        banner: '/uploads/events/conference-hall.jpg',
        city: 'Peshawar',
        venue: 'NIC Peshawar Hall',
        address: 'PTCL Training Centre, Board Bazar, Peshawar',
        daysOffset: 38,
        start: '10:00:00',
        end: '17:00:00',
        capacity: 400,
        featured: 0,
        trending: 0,
        seating: 0,
        short: 'Empowering emerging founders in KP with keynote mentoring, angel investor office hours, and pitch prizes.',
        tickets: [
          { name: 'Free Community Pass', price: 0, qty: 300, color: '#16A34A' },
          { name: 'VIP Networking', price: 1500, qty: 80, color: '#4338CA' },
        ],
      },
      {
        title: 'Rawalpindi Esports Championship',
        slug: 'rawalpindi-esports-championship',
        category: 'sports',
        org: orgIndus,
        banner: '/uploads/events/sports-arena.jpg',
        city: 'Rawalpindi',
        venue: 'Ayub Park Indoor Arena',
        address: 'GT Road, Rawalpindi',
        daysOffset: 24,
        start: '11:00:00',
        end: '21:00:00',
        capacity: 950,
        featured: 0,
        trending: 1,
        seating: 0,
        short: 'Regional LAN finals featuring Valorant, Tekken 8, and EA FC brackets with cash prize pools.',
        tickets: [
          { name: 'Spectator Pass', price: 700, qty: 700, color: '#16A34A' },
          { name: 'Competitor Slot', price: 2000, qty: 150, color: '#2563EB' },
        ],
      },
      {
        title: 'Acoustic Sunset Festival',
        slug: 'acoustic-sunset-festival',
        category: 'music',
        org: orgArts,
        banner: '/uploads/events/music-concert.jpg',
        city: 'Islamabad',
        venue: 'Shakarparian Amphitheatre',
        address: 'Shakarparian Hills, Islamabad',
        daysOffset: 48,
        start: '16:30:00',
        end: '22:00:00',
        capacity: 1100,
        featured: 0,
        trending: 0,
        seating: 0,
        short: 'Indie bands, acoustic singers, artisan coffee bars, and twilight hill views.',
        tickets: [
          { name: 'General Admission', price: 1600, qty: 800, color: '#9333EA' },
          { name: 'VIP Lounge', price: 4200, qty: 150, color: '#4338CA' },
        ],
      },
      {
        title: 'Data Science & Analytics Conclave',
        slug: 'data-science-analytics-conclave',
        category: 'conferences',
        org: orgTech,
        banner: '/uploads/events/tech-summit.jpg',
        city: 'Lahore',
        venue: 'LUMS Auditorium',
        address: 'Sector U, DHA Phase 5, Lahore',
        daysOffset: 52,
        start: '09:30:00',
        end: '17:00:00',
        capacity: 500,
        featured: 0,
        trending: 0,
        seating: 0,
        short: 'Practical talks on ML pipelines, BI visualization, and responsible AI governance.',
        tickets: [
          { name: 'Student', price: 900, qty: 200, color: '#06B6D4' },
          { name: 'Standard', price: 2400, qty: 250, color: '#0F766E' },
        ],
      },
      {
        title: 'Quetta Literary & Book Fair',
        slug: 'quetta-literary-book-fair',
        category: 'education',
        org: orgArts,
        banner: '/uploads/events/art-exhibition.jpg',
        city: 'Quetta',
        venue: 'Serena Hotel Gardens',
        address: 'Shahrah-e-Zarghoon, Quetta',
        daysOffset: 56,
        start: '10:00:00',
        end: '19:00:00',
        capacity: 750,
        featured: 0,
        trending: 0,
        seating: 0,
        short: 'Three days of author readings, poetry recitals, student debates, and independent publishers.',
        tickets: [
          { name: 'Free Entry Pass', price: 0, qty: 650, color: '#2563EB' },
        ],
      },
      {
        title: 'Karachi International Food Carnival',
        slug: 'karachi-international-food-carnival',
        category: 'others',
        org: orgIndus,
        banner: '/uploads/events/business-expo.jpg',
        city: 'Karachi',
        venue: 'Beach Park Clifton Block 4',
        address: 'Clifton Sea View, Karachi',
        daysOffset: 42,
        start: '16:00:00',
        end: '23:30:00',
        capacity: 3000,
        featured: 0,
        trending: 1,
        seating: 0,
        short: 'Over 80 culinary vendors, live chef demos, family zones, and evening concerts by the sea.',
        tickets: [
          { name: 'Entry Pass', price: 500, qty: 2500, color: '#475569' },
          { name: 'Tasting Lounge', price: 2200, qty: 300, color: '#4338CA' },
        ],
      },
      {
        title: 'Indie Cinema Premiere Night',
        slug: 'indie-cinema-premiere-night',
        category: 'entertainment',
        org: orgArts,
        banner: '/uploads/events/conference-hall.jpg',
        city: 'Lahore',
        venue: 'Cue Cinemas Gulberg',
        address: 'Main Boulevard Gulberg III, Lahore',
        daysOffset: 29,
        start: '18:30:00',
        end: '21:30:00',
        capacity: 220,
        featured: 0,
        trending: 0,
        seating: 1,
        rows: 5,
        cols: 8,
        short: 'Award-winning Pakistani short films followed by an interactive director Q&A session.',
        tickets: [
          { name: 'Standard', price: 1500, qty: 160, color: '#E11D48' },
          { name: 'VIP', price: 3200, qty: 60, color: '#4338CA' },
        ],
      },
      // Completed past event for verified reviews demo
      {
        title: 'Pakistan Web Engineering Summit 2026',
        slug: 'pakistan-web-engineering-summit-2026',
        category: 'technology',
        org: orgTech,
        banner: '/uploads/events/tech-summit.jpg',
        city: 'Lahore',
        venue: 'Faletti’s Grand Ballroom',
        address: '24 Egerton Road, Lahore',
        daysOffset: -12,
        start: '09:30:00',
        end: '17:00:00',
        capacity: 500,
        featured: 0,
        trending: 0,
        seating: 0,
        status: 'published',
        short: 'An acclaimed summit exploring modern frontend frameworks, API security, and high-availability databases.',
        tickets: [
          { name: 'Standard', price: 2000, qty: 350, color: '#2563EB' },
          { name: 'VIP', price: 5000, qty: 100, color: '#4338CA' },
        ],
      },
      // Pending approval event for Admin Dashboard demo
      {
        title: 'Islamabad Robotics & IoT Hackathon',
        slug: 'islamabad-robotics-iot-hackathon',
        category: 'technology',
        org: orgTech,
        banner: '/uploads/events/workshop-lab.jpg',
        city: 'Islamabad',
        venue: 'Pak-China Friendship Centre',
        address: 'Garden Avenue, Islamabad',
        daysOffset: 60,
        start: '08:30:00',
        end: '18:00:00',
        capacity: 300,
        featured: 0,
        trending: 0,
        seating: 0,
        status: 'pending_approval',
        short: '24-hour hardware and IoT challenge solving smart-city energy and transit problems.',
        tickets: [
          { name: 'Team Pass', price: 3000, qty: 100, color: '#4338CA' },
        ],
      },
    ];

    const eventMap = {};
    for (const ev of eventsList) {
      const status = ev.status || 'published';
      const [existing] = await conn.execute('SELECT id FROM events WHERE slug = ?', [ev.slug]);
      let eventId;
      if (existing.length) {
        eventId = existing[0].id;
      } else {
        const [ins] = await conn.execute(
          `INSERT INTO events (
            organizer_id, category_id, title, slug, short_description, description, banner_url,
            event_date, end_date, start_time, end_time, venue_name, address, city, country, maps_url,
            contact_name, contact_email, contact_phone, capacity, has_seating, seat_rows, seat_cols,
            terms_and_conditions, is_featured, is_trending, status, published_at, views_count
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pakistan', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ev.org,
            catIds[ev.category],
            ev.title,
            ev.slug,
            ev.short,
            `${ev.short}\n\nJoin industry pioneers, creators, and passionate attendees at ${ev.venue}, ${ev.city}. Enjoy curated keynote sessions, live Q&A panels, networking lounges, and seamless QR-code entry powered by EventSphere.\n\nHighlights:\n• Curated speaker lineup and live demonstrations\n• Interactive networking and sponsor showcase\n• Instant digital QR ticket delivery with PDF download\n• Dedicated check-in gates for zero-wait entry`,
            ev.banner,
            addDays(now, ev.daysOffset),
            addDays(now, ev.daysOffset),
            ev.start,
            ev.end,
            ev.venue,
            ev.address,
            ev.city,
            `https://maps.google.com/?q=${encodeURIComponent(`${ev.venue}, ${ev.city}, Pakistan`)}`,
            'EventSphere Support Desk',
            'events@eventsphere.pk',
            '+92 42 3578 9000',
            ev.capacity,
            ev.seating ? 1 : 0,
            ev.rows || 0,
            ev.cols || 0,
            'Tickets are non-transferable once checked in. Please present your valid QR pass at the gate.',
            ev.featured || 0,
            ev.trending || 0,
            status,
            status === 'published' ? toMysqlDateTime() : null,
            Math.floor(Math.random() * 650) + 120,
          ]
        );
        eventId = ins.insertId;

        await conn.execute('INSERT INTO event_images (event_id, image_url, is_primary, sort_order) VALUES (?, ?, 1, 0)', [eventId, ev.banner]);

        const tts = [];
        for (const t of ev.tickets) {
          const [tRes] = await conn.execute(
            `INSERT INTO ticket_types (event_id, name, description, price, quantity, available_quantity, max_per_order, color)
             VALUES (?, ?, ?, ?, ?, ?, 10, ?)`,
            [eventId, t.name, `${t.name} access pass for ${ev.title}`, t.price, t.qty, t.qty, t.color]
          );
          tts.push({ id: tRes.insertId, name: t.name, price: t.price });
        }

        if (ev.seating) {
          await generateSeatsForEvent(conn, { eventId, rows: ev.rows || 6, cols: ev.cols || 10, ticketTypes: tts });
        }

        if (status === 'pending_approval') {
          await conn.execute("INSERT INTO event_approvals (event_id, action, remarks) VALUES (?, 'submitted', 'Pending admin verification')", [eventId]);
        }
      }
      eventMap[ev.slug] = eventId;
    }

    // 5. Coupons
    await conn.execute(
      `INSERT IGNORE INTO coupons (code, description, discount_type, discount_value, min_order_amount, max_discount_amount, usage_limit, valid_from, valid_until, is_active, created_by)
       VALUES
       ('WELCOME15', '15% off your first booking', 'percentage', 15, 1000, 1500, 500, DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(NOW(), INTERVAL 120 DAY), 1, ?),
       ('SPHERE500', 'Flat PKR 500 off orders above PKR 2,500', 'fixed', 500, 2500, 500, 200, DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_ADD(NOW(), INTERVAL 90 DAY), 1, ?)`,
      [userIds['admin@eventsphere.pk'], userIds['admin@eventsphere.pk']]
    );

    // 6. Staff assignments (assign staff@eventsphere.pk to key upcoming events)
    const staffId = userIds['staff@eventsphere.pk'];
    for (const slug of ['pakistan-ai-cloud-summit-2027', 'lahore-sufi-symphony-night', 'karachi-startup-fintech-expo', 'full-stack-react-node-bootcamp']) {
      if (eventMap[slug]) {
        await conn.execute(
          `INSERT IGNORE INTO staff_event_assignments (event_id, staff_user_id, assigned_by, gate_name, is_active)
           VALUES (?, ?, ?, 'Main Gate A', 1)`,
          [eventMap[slug], staffId, userIds['admin@eventsphere.pk']]
        );
      }
    }

    // 7. Sample Bookings, Payments, QR Tickets & Analytics history
    const sampleBookings = [
      { user: 'attendee@eventsphere.pk', slug: 'pakistan-ai-cloud-summit-2027', qty: 2, daysAgo: 2 },
      { user: 'zainab@example.pk', slug: 'lahore-sufi-symphony-night', qty: 2, daysAgo: 4 },
      { user: 'hassan@example.pk', slug: 'karachi-startup-fintech-expo', qty: 3, daysAgo: 5 },
      { user: 'ayesha@example.pk', slug: 'full-stack-react-node-bootcamp', qty: 1, daysAgo: 6 },
      { user: 'attendee@eventsphere.pk', slug: 'pakistan-web-engineering-summit-2026', qty: 1, daysAgo: 15 },
      { user: 'zainab@example.pk', slug: 'pakistan-web-engineering-summit-2026', qty: 2, daysAgo: 18 },
      { user: 'hassan@example.pk', slug: 'margalla-half-marathon-2027', qty: 2, daysAgo: 8 },
      { user: 'ayesha@example.pk', slug: 'modern-design-art-biennale', qty: 3, daysAgo: 10 },
      { user: 'zainab@example.pk', slug: 'stand-up-comedy-gala-lahore', qty: 2, daysAgo: 1 },
      { user: 'hassan@example.pk', slug: 'rawalpindi-esports-championship', qty: 4, daysAgo: 3 },
      { user: 'attendee@eventsphere.pk', slug: 'acoustic-sunset-festival', qty: 2, daysAgo: 7 },
    ];

    for (const sb of sampleBookings) {
      const eventId = eventMap[sb.slug];
      if (!eventId) continue;
      const uid = userIds[sb.user];
      const [uInfo] = await conn.execute('SELECT full_name, email, phone FROM users WHERE id = ?', [uid]);
      const [tts] = await conn.execute('SELECT * FROM ticket_types WHERE event_id = ? ORDER BY price ASC LIMIT 1', [eventId]);
      if (!tts.length) continue;
      const tt = tts[0];
      const subtotal = Number(tt.price) * sb.qty;
      const fee = Math.round(subtotal * 0.025 * 100) / 100;
      const total = Math.round((subtotal + fee) * 100) / 100;
      const bookingRef = generateBookingRef();
      const createdAt = new Date(Date.now() - sb.daysAgo * 86400000);
      const createdMysql = toMysqlDateTime(createdAt);

      const [bRes] = await conn.execute(
        `INSERT INTO bookings (
          booking_reference, user_id, event_id, attendee_name, attendee_email, attendee_phone,
          total_quantity, subtotal, discount_amount, service_fee, tax_amount, total_amount, currency,
          payment_method, payment_status, booking_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, 'PKR', 'test_sandbox', 'paid', 'confirmed', ?)`,
        [bookingRef, uid, eventId, uInfo[0].full_name, uInfo[0].email, uInfo[0].phone, sb.qty, subtotal, fee, total, createdMysql]
      );
      const bookingId = bRes.insertId;

      // Link seats if seated event
      const [evSeatInfo] = await conn.execute('SELECT has_seating FROM events WHERE id = ?', [eventId]);
      let assignedSeats = [];
      if (evSeatInfo[0]?.has_seating) {
        const [avail] = await conn.execute("SELECT id FROM seats WHERE event_id = ? AND status = 'available' LIMIT ?", [eventId, sb.qty]);
        assignedSeats = avail.map((a) => a.id);
        for (const sid of assignedSeats) {
          await conn.execute("UPDATE seats SET status = 'booked' WHERE id = ?", [sid]);
        }
      }

      const [biRes] = await conn.execute(
        `INSERT INTO booking_items (booking_id, ticket_type_id, seat_id, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [bookingId, tt.id, assignedSeats[0] || null, tt.price, sb.qty, subtotal]
      );

      await conn.execute('UPDATE ticket_types SET available_quantity = GREATEST(0, available_quantity - ?) WHERE id = ?', [sb.qty, tt.id]);

      await conn.execute(
        `INSERT INTO payments (booking_id, user_id, provider, transaction_reference, amount, currency, status, paid_at, created_at)
         VALUES (?, ?, 'test_sandbox', ?, ?, 'PKR', 'paid', ?, ?)`,
        [bookingId, uid, `SBX-SEED-${bookingId}-${generateToken(3).toUpperCase()}`, total, createdMysql, createdMysql]
      );

      for (let i = 0; i < sb.qty; i++) {
        const ticketCode = generateTicketCode();
        const verToken = generateToken(20);
        const qrPayload = buildSignedQrPayload(ticketCode, verToken, eventId);
        const qrDataUrl = await generateQrDataUrl(qrPayload);
        await conn.execute(
          `INSERT INTO tickets (
            ticket_code, verification_token, booking_id, booking_item_id, event_id, user_id,
            ticket_type_id, seat_id, attendee_name, attendee_email, qr_payload, qr_data_url, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valid')`,
          [ticketCode, verToken, bookingId, biRes.insertId, eventId, uid, tt.id, assignedSeats[i] || null, uInfo[0].full_name, uInfo[0].email, qrPayload, qrDataUrl]
        );
      }
    }

    // 8. Sample Reviews
    const reviewEvent = eventMap['pakistan-web-engineering-summit-2026'];
    if (reviewEvent) {
      await conn.execute(
        `INSERT IGNORE INTO reviews (event_id, user_id, rating, title, comment, status)
         VALUES (?, ?, 5, 'World-class organization!', 'Check-in took less than 5 seconds with EventSphere QR scanning. The speaker sessions on React and MySQL were top-notch.', 'published'),
                (?, ?, 5, 'Smooth ticketing & great crowd', 'Loved downloading the PDF ticket right from my dashboard. Looking forward to the 2027 edition!', 'published')`,
        [reviewEvent, userIds['attendee@eventsphere.pk'], reviewEvent, userIds['zainab@example.pk']]
      );
    }
    const aiEvent = eventMap['pakistan-ai-cloud-summit-2027'];
    if (aiEvent) {
      await conn.execute(
        `INSERT IGNORE INTO reviews (event_id, user_id, rating, title, comment, status)
         VALUES (?, ?, 5, 'Cannot wait for this summit!', 'Interactive seat booking worked seamlessly and my VIP QR pass arrived immediately.', 'published')`,
        [aiEvent, userIds['attendee@eventsphere.pk']]
      );
    }

    // 9. Sample Notifications
    await conn.execute(
      `INSERT INTO notifications (user_id, title, message, type, link)
       VALUES
       (?, 'Welcome to EventSphere!', 'Your tickets for Pakistan AI & Cloud Summit 2027 are ready in your dashboard.', 'booking', '/dashboard'),
       (?, '1 Event Awaiting Approval', 'Islamabad Robotics & IoT Hackathon was submitted for moderation.', 'event', '/admin/dashboard?tab=events'),
       (?, 'Sales Milestone Reached', 'Your events have generated confirmed ticket bookings! View live analytics.', 'success', '/organizer/dashboard')`,
      [userIds['attendee@eventsphere.pk'], userIds['admin@eventsphere.pk'], userIds['techorg@eventsphere.pk']]
    );

    console.log('[DB Seed] Completed successfully! 22 events, 10 categories, 9 users, sample bookings & QR tickets ready.');
    console.log(`[DB Seed] Local dev demo password for seeded accounts: ${demoPassword}`);
  } finally {
    await conn.end();
  }
}

seedDatabase().catch((err) => {
  console.error('[DB Seed] Failed:', err);
  process.exit(1);
});
