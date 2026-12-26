/**
 * Simulated Demo Accounts (Frontend-Only).
 * NOTICE: Never use real credentials in production or treat LocalStorage auth as secure.
 * Password checking here uses simple demo values for interactive testing only.
 */

export const INITIAL_USERS = [
  {
    id: 'usr-demo-customer',
    name: 'Aarav Sharma',
    email: 'customer@megzcart.demo',
    phone: '9876543210',
    role: 'customer',
    demoPasscode: 'demo1234',
    status: 'Active',
    createdAt: '2026-01-14T10:20:00.000Z',
    addresses: [
      {
        id: 'addr-101',
        fullName: 'Aarav Sharma',
        phone: '9876543210',
        houseNo: '402, Skylark Residency',
        street: '100 Feet Road',
        area: 'Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560038',
        country: 'India',
        type: 'Home',
        isDefault: true,
      },
      {
        id: 'addr-102',
        fullName: 'Aarav Sharma',
        phone: '9876543210',
        houseNo: 'Floor 7, Tower B, Prestige Tech Park',
        street: 'Outer Ring Road',
        area: 'Marathahalli',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560103',
        country: 'India',
        type: 'Office',
        isDefault: false,
      },
    ],
  },
  {
    id: 'usr-demo-admin',
    name: 'Meera Iyer',
    email: 'admin@megzcart.demo',
    phone: '9820112233',
    role: 'admin',
    demoPasscode: 'admin1234',
    status: 'Active',
    createdAt: '2025-11-02T08:00:00.000Z',
    addresses: [],
  },
  {
    id: 'usr-cust-2',
    name: 'Priya Nair',
    email: 'priya.nair@example.demo',
    phone: '9845098450',
    role: 'customer',
    demoPasscode: 'demo1234',
    status: 'Active',
    createdAt: '2026-03-22T14:35:00.000Z',
    addresses: [],
  },
  {
    id: 'usr-cust-3',
    name: 'Rohan Kulkarni',
    email: 'rohan.k@example.demo',
    phone: '9765432109',
    role: 'customer',
    demoPasscode: 'demo1234',
    status: 'Active',
    createdAt: '2026-05-09T09:15:00.000Z',
    addresses: [],
  },
  {
    id: 'usr-cust-4',
    name: 'Ananya Verma',
    email: 'ananya.verma@example.demo',
    phone: '9910099100',
    role: 'customer',
    demoPasscode: 'demo1234',
    status: 'Inactive',
    createdAt: '2026-06-18T16:50:00.000Z',
    addresses: [],
  },
];

export const TESTIMONIALS = [
  {
    id: 't-1',
    name: 'Vikram Deshmukh',
    city: 'Pune',
    rating: 5,
    quote:
      'Megzcart feels genuinely refined compared to cluttered marketplaces. Product photography, delivery tracking, and packaging expectations are spot on.',
    tag: 'Verified Demo Shopper',
  },
  {
    id: 't-2',
    name: 'Kavya Menon',
    city: 'Kochi',
    rating: 5,
    quote:
      'The comparison view helped me pick between two ultrabooks in minutes. Checkout was seamless and the wishlist synced across sessions effortlessly.',
    tag: 'Electronics Buyer',
  },
  {
    id: 't-3',
    name: 'Siddharth Rao',
    city: 'Hyderabad',
    rating: 4,
    quote:
      'Love the minimal curation across footwear, watches, and home essentials. Everything feels thoughtfully sourced rather than overwhelming.',
    tag: 'Repeat Customer',
  },
];
