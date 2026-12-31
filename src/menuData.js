export const menuCategories = [
  {
    id: 'hot-coffee',
    folder: 'hot coffee',
    fps: 14,
    eyebrow: 'THE HOUSE CLASSICS · 01',
    title: 'HOT COFFEE',
    subtitle: 'Rich aromas. Beautifully crafted. Perfectly brewed.',
    products: [
      { name: 'Cappuccino', description: 'Velvety steamed milk, a delicate crown of foam.', price: '₹280', image: '/images/products/cappuccino.jpg' },
      { name: 'Café Latte', description: 'Slow-pulled espresso softened with silky milk.', price: '₹300', image: '/images/products/cafe-latte.jpg' },
      { name: 'Americano', description: 'A beautifully balanced espresso, opened with hot water.', price: '₹240', image: '/images/products/americano.jpg' },
    ],
  },
  {
    id: 'iced-latte',
    folder: 'iced lattee',
    fps: 14,
    eyebrow: 'SLOW SIPS · 02',
    title: 'ICED LATTE',
    subtitle: 'Chilled perfection. Smooth flavours. Refreshing moments.',
    products: [
      { name: 'Iced Americano', description: 'Bright espresso poured over clear, cold ice.', price: '₹290', image: '/images/products/iced-americano.jpg' },
      { name: 'Iced Latte', description: 'A cool, creamy classic with a gentle coffee finish.', price: '₹320', image: '/images/products/iced-latte.jpg' },
      { name: 'Iced Caramel Latte', description: 'Espresso, chilled milk and a ribbon of caramel.', price: '₹360', image: '/images/products/iced-caramel-latte.jpg' },
    ],
  },
  {
    id: 'beyond-coffee',
    folder: 'non coffee',
    fps: 13,
    eyebrow: 'A LITTLE SOMETHING ELSE · 03',
    title: 'BEYOND COFFEE',
    subtitle: 'Something special for every kind of craving.',
    products: [
      { name: 'Matcha Latte', description: 'Ceremonial-style green tea, gently whisked and creamy.', price: '₹340', image: '/images/products/matcha-latte.jpg' },
      { name: 'Hot Chocolate', description: 'A deep, comforting cocoa with a soft velvet finish.', price: '₹320', image: '/images/products/hot-chocolate.jpg' },
      { name: 'Iced Chocolate', description: 'Chilled chocolate, poured slowly over fresh ice.', price: '₹350', image: '/images/products/iced-chocolate.jpg' },
    ],
  },
  {
    id: 'desserts',
    folder: 'dessert',
    fps: 12,
    eyebrow: 'SOMETHING SWEET · 04',
    title: 'DESSERTS & BITES',
    subtitle: 'Sweet moments, beautifully made.',
    products: [
      { name: 'Chocolate Brownie', description: 'A little crisp at the edge, tender in the middle.', price: '₹260', image: '/images/products/chocolate-brownie.jpg' },
      { name: 'Classic Cheesecake', description: 'A smooth, buttery slice with a delicate crumb.', price: '₹320', image: '/images/products/cheesecake.jpg' },
      { name: 'Butter Croissant', description: 'Golden, flaky layers made for a slow morning.', price: '₹220', image: '/images/products/croissant.jpg' },
    ],
  },
];

export const storyImages = [
  { src: '/images/story/cafe-interior.jpg', alt: 'Warm, sunlit boutique café interior', caption: 'A place to settle in' },
  { src: '/images/story/coffee-ritual.jpg', alt: 'A freshly made coffee served in a quiet café', caption: 'Made with intention' },
  { src: '/images/story/cafe-details.jpg', alt: 'Thoughtful details in an elegant café', caption: 'The pleasure is in the details' },
];

export const reviews = [
  { name: 'Sample Guest 01', quote: '“A lovely little pause in the middle of a busy day. The coffee is thoughtful, and the space makes you want to stay.”', image: '/images/reviews/guest-01.jpg', alt: 'Warm, empty European café dining room' },
  { name: 'Sample Guest 02', quote: '“Beautifully balanced coffee and the kindest details. It feels like finding a new favourite corner of the city.”', image: '/images/reviews/guest-02.jpg', alt: 'Quiet espresso bar with warm wood and softly lit shelves' },
  { name: 'Sample Guest 03', quote: '“The iced latte was wonderful, but the warm, unhurried atmosphere is what brought me back.”', image: '/images/reviews/guest-03.jpg', alt: 'Sunlit café counter and coffee menu, unoccupied' },
  { name: 'Sample Guest 04', quote: '“A genuinely special place to meet, slow down and enjoy something made with care.”', image: '/images/reviews/guest-04.jpg', alt: 'Refined café bar surrounded by ambient pendant lighting' },
];
