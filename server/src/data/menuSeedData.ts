import { DAYS_OF_WEEK, MEAL_TYPES, IMessMenuData, WeekDaysMap } from '../models/MessMenu';

export function createEmptyWeekDays(): WeekDaysMap {
  const days = {} as WeekDaysMap;
  for (const day of DAYS_OF_WEEK) {
    days[day] = {
      Breakfast: [],
      Lunch: [],
      Snacks: [],
      Dinner: [],
    };
  }
  return days;
}

export function cloneWeekDays(source?: Partial<WeekDaysMap>): WeekDaysMap {
  const cloned = createEmptyWeekDays();
  if (!source) return cloned;
  for (const day of DAYS_OF_WEEK) {
    const srcDay = source[day];
    if (!srcDay) continue;
    for (const meal of MEAL_TYPES) {
      const srcDishes = Array.isArray(srcDay[meal]) ? srcDay[meal] : [];
      cloned[day][meal] = srcDishes.map((d) => String(d).trim()).filter(Boolean);
    }
  }
  return cloned;
}

const NOW_ISO = new Date('2026-11-30T08:00:00.000Z').toISOString();

export const INITIAL_MESS_MENUS: IMessMenuData[] = [
  {
    hostelId: 'BH-01-M1',
    hostelName: 'BH-01 Dining Hall 1 (Central)',
    linkedHallIds: ['BH-01-M-1', 'BH-01-M1'],
    activeWeekId: 'Week-01',
    weeks: [
      {
        weekId: 'Week-01',
        weekLabel: 'Week 01 — Classic North & South Cycle',
        notes: 'Balanced cyclic menu for Boys Hostel 01 Main Dining Hall',
        updatedBy: 'Dr. Neeraj Kumar',
        updatedAt: NOW_ISO,
        days: {
          Sun: {
            Breakfast: ['Masala Dosa', 'Sambar', 'Coconut Chutney', 'Tea', 'Banana'],
            Lunch: ['Veg Biryani', 'Paneer Butter Masala', 'Boondi Raita', 'Tandoori Roti', 'Gulab Jamun'],
            Snacks: ['Samosa', 'Tamarind Chutney', 'Masala Chai'],
            Dinner: ['Dal Makhani', 'Jeera Rice', 'Mix Veg', 'Butter Naan', 'Green Salad'],
          },
          Mon: {
            Breakfast: ['Poha', 'Jalebi', 'Boiled Egg', 'Cornflakes & Milk', 'Tea'],
            Lunch: ['Rajma Masala', 'Aloo Gobhi', 'Steamed Rice', 'Phulka Roti', 'Curd'],
            Snacks: ['Bread Pakora', 'Mint Chutney', 'Coffee'],
            Dinner: ['Kadai Paneer', 'Tadka Dal', 'Steamed Rice', 'Tawa Roti', 'Seviyan Kheer'],
          },
          Tue: {
            Breakfast: ['Aloo Paratha', 'Curd', 'Mixed Pickle', 'Coffee'],
            Lunch: ['Chole Bhature', 'Pulao Rice', 'Onion Salad', 'Buttermilk'],
            Snacks: ['Aloo Tikki Chaat', 'Sweet Chutney', 'Ginger Tea'],
            Dinner: ['Palak Paneer', 'Yellow Dal Fry', 'Jeera Rice', 'Phulka Roti', 'Moong Dal Halwa'],
          },
          Wed: {
            Breakfast: ['Idli', 'Medu Vada', 'Sambar', 'Tomato Chutney', 'Tea'],
            Lunch: ['Kadhi Pakora', 'Bhindi Fry', 'Steamed Rice', 'Tawa Roti', 'Papad'],
            Snacks: ['Veg Sandwich', 'Tomato Ketchup', 'Cold Coffee'],
            Dinner: ['Matar Paneer', 'Chicken Curry (Opt)', 'Dal Panchmel', 'Tandoori Roti', 'Rice'],
          },
          Thu: {
            Breakfast: ['Chole Puri', 'Sooji Halwa', 'Boiled Egg', 'Tea'],
            Lunch: ['Dal Tadka', 'Dum Aloo', 'Jeera Rice', 'Phulka Roti', 'Raita'],
            Snacks: ['Khaman Dhokla', 'Green Chutney', 'Lemon Tea'],
            Dinner: ['Malai Kofta', 'Arhar Dal', 'Peas Pulao', 'Butter Roti', 'Custard'],
          },
          Fri: {
            Breakfast: ['Onion Uttapam', 'Sambar', 'Coconut Chutney', 'Milk', 'Apple'],
            Lunch: ['Paneer Do Pyaza', 'Black Chana', 'Steamed Rice', 'Roti', 'Curd'],
            Snacks: ['Veg Maggi', 'Roasted Peanuts', 'Masala Chai'],
            Dinner: ['Shahi Paneer', 'Egg Curry (Opt)', 'Dal Fry', 'Naan', 'Veg Pulao'],
          },
          Sat: {
            Breakfast: ['Gobhi Paratha', 'White Butter', 'Dahi', 'Tea'],
            Lunch: ['Kala Chana Masala', 'Cabbage Peas', 'Khichdi', 'Tawa Roti', 'Papad'],
            Snacks: ['Pav Bhaji', 'Lemon Wedges', 'Hot Coffee'],
            Dinner: ['Soyabean Chaap', 'Masoor Dal', 'Steamed Rice', 'Phulka Roti', 'Ice Cream'],
          },
        },
      },
      {
        weekId: 'Week-02',
        weekLabel: 'Week 02 — Chef Special Rotation',
        notes: 'Second rotation featuring seasonal greens and South Indian mornings',
        updatedBy: 'Dr. Neeraj Kumar',
        updatedAt: NOW_ISO,
        days: {
          Sun: {
            Breakfast: ['Rava Dosa', 'Sambar', 'Red Chutney', 'Coffee'],
            Lunch: ['Kashmiri Pulao', 'Paneer Lababdar', 'Raita', 'Garlic Naan', 'Rasgulla'],
            Snacks: ['Pani Puri', 'Chana Chaat', 'Iced Tea'],
            Dinner: ['Dal Bukhara', 'Aloo Matar', 'Steamed Rice', 'Tawa Roti', 'Fruit Salad'],
          },
          Mon: {
            Breakfast: ['Methi Paratha', 'Curd', 'Pickle', 'Tea'],
            Lunch: ['Lobia Curry', 'Baingan Bharta', 'Rice', 'Phulka Roti', 'Chaas'],
            Snacks: ['Bhel Puri', 'Masala Chai'],
            Dinner: ['Paneer Tikka Masala', 'Toor Dal', 'Jeera Rice', 'Butter Roti'],
          },
          Tue: {
            Breakfast: ['Vermicelli Upma', 'Boiled Egg', 'Bread Jam', 'Milk'],
            Lunch: ['Pindi Chana', 'Mix Veg', 'Jeera Rice', 'Puri', 'Onion Salad'],
            Snacks: ['Kachori', 'Aloo Sabzi', 'Tea'],
            Dinner: ['Lauki Chana Dal', 'Soyabean Curry', 'Rice', 'Roti', 'Kheer'],
          },
          Wed: {
            Breakfast: ['Paneer Paratha', 'Mint Raita', 'Coffee'],
            Lunch: ['Moong Dal Tadka', 'Aloo Jeera', 'Steamed Rice', 'Roti', 'Curd'],
            Snacks: ['Spring Roll', 'Schezwan Dip', 'Ginger Tea'],
            Dinner: ['Egg Biryani', 'Veg Manchurian', 'Fried Rice', 'Boondi Raita'],
          },
          Thu: {
            Breakfast: ['Pesarattu', 'Ginger Chutney', 'Upma', 'Tea'],
            Lunch: ['Sarso Ka Saag', 'Makki Roti', 'Plain Rice', 'Gur', 'Buttermilk'],
            Snacks: ['Corn Chaat', 'Nimbu Pani'],
            Dinner: ['Paneer Makhani', 'Dal Fry', 'Rice', 'Tandoori Roti', 'Gajar Halwa'],
          },
          Fri: {
            Breakfast: ['Sabudana Khichdi', 'Boiled Egg', 'Banana', 'Tea'],
            Lunch: ['Rajma Chawal', 'Aloo Methi', 'Phulka Roti', 'Papad', 'Salad'],
            Snacks: ['Dahi Vada', 'Sev', 'Masala Chai'],
            Dinner: ['Kadai Veg', 'Chicken Lababdar (Opt)', 'Dal Tadka', 'Naan', 'Rice'],
          },
          Sat: {
            Breakfast: ['Puri Bhaji', 'Jalebi', 'Coffee'],
            Lunch: ['Sambar Rice', 'Curd Rice', 'Aloo Fry', 'Appalam', 'Pickle'],
            Snacks: ['Veg Cutlet', 'Tomato Sauce', 'Tea'],
            Dinner: ['Navratan Korma', 'Black Dal', 'Pulao', 'Roti', 'Rasmalai'],
          },
        },
      },
      {
        weekId: 'Week-03',
        weekLabel: 'Week 03 — High-Protein & Campus Favorites',
        notes: 'Third rotation tuned for exam week energy and low waste',
        updatedBy: 'Dr. Neeraj Kumar',
        updatedAt: NOW_ISO,
        days: {
          Sun: {
            Breakfast: ['Chole Kulche', 'Lassi', 'Seasonal Fruit'],
            Lunch: ['Hyderabadi Veg Dum Biryani', 'Mirchi Ka Salan', 'Raita', 'Gulab Jamun'],
            Snacks: ['Masala Sweet Corn', 'Cold Coffee'],
            Dinner: ['Paneer Bhurji', 'Dal Makhani', 'Roti', 'Jeera Rice'],
          },
          Mon: {
            Breakfast: ['Sprouts Chaat', 'Omelette / Besan Chilla', 'Brown Bread', 'Tea'],
            Lunch: ['Tadka Dal', 'Karela Pyaz', 'Steamed Rice', 'Multigrain Roti', 'Curd'],
            Snacks: ['Aloo Bonda', 'Coconut Chutney', 'Masala Chai'],
            Dinner: ['Matar Mushroom', 'Chana Dal', 'Rice', 'Phulka Roti', 'Phirni'],
          },
          Tue: {
            Breakfast: ['Kanda Poha', 'Sev', 'Boiled Egg', 'Milk'],
            Lunch: ['Punjabi Kadhi', 'Jeera Aloo', 'Steamed Rice', 'Roti', 'Boondi Raita'],
            Snacks: ['Samosa Chaat', 'Ginger Tea'],
            Dinner: ['Chilli Paneer Dry', 'Veg Hakka Noodles', 'Fried Rice', 'Manchurian Gravy'],
          },
          Wed: {
            Breakfast: ['Plain Dosa', 'Mysore Chutney', 'Sambar', 'Coffee'],
            Lunch: ['Masoor Dal', 'Gajar Matar', 'Rice', 'Tawa Roti', 'Buttermilk'],
            Snacks: ['Grilled Cheese Sandwich', 'Tea'],
            Dinner: ['Shahi Tukda', 'Butter Chicken (Opt)', 'Paneer Handi', 'Dal', 'Butter Naan'],
          },
          Thu: {
            Breakfast: ['Mix Veg Paratha', 'White Butter', 'Curd', 'Tea'],
            Lunch: ['Kabul Chana', 'Aloo Palak', 'Peas Pulao', 'Roti', 'Salad'],
            Snacks: ['Poha Cutlet', 'Mint Chutney', 'Coffee'],
            Dinner: ['Aloo Gobhi Masala', 'Urad Dal', 'Steamed Rice', 'Roti', 'Custard'],
          },
          Fri: {
            Breakfast: ['Idli Sambar', 'Medu Vada', 'Egg Bhurji', 'Tea'],
            Lunch: ['Rajma Kashmiri', 'Tinda Masala', 'Rice', 'Phulka Roti', 'Raita'],
            Snacks: ['Paneer Pakora', 'Ketchup', 'Masala Chai'],
            Dinner: ['Palak Corn', 'Arhar Dal', 'Jeera Rice', 'Tandoori Roti', 'Kulfi'],
          },
          Sat: {
            Breakfast: ['Daliya Porridge', 'Toast & Butter', 'Banana', 'Coffee'],
            Lunch: ['Moong Khichdi', 'Kadhi', 'Aloo Chokha', 'Papad', 'Pickle'],
            Snacks: ['Vada Pav', 'Fried Chilli', 'Tea'],
            Dinner: ['Paneer Pasanda', 'Dal Fry', 'Veg Pulao', 'Naan', 'Brownie'],
          },
        },
      },
    ],
  },
  {
    hostelId: 'BH-02-M2',
    hostelName: 'BH-02 Dining Hall 2 (North Wing)',
    linkedHallIds: ['BH-02-M-2', 'BH-02-M2'],
    activeWeekId: 'Week-01',
    weeks: [
      {
        weekId: 'Week-01',
        weekLabel: 'Week 01 — Hostel 02 Standard Menu',
        notes: 'North Wing dining hall balanced vegetarian & optional egg/non-veg plan',
        updatedBy: 'Dr. Neeraj Kumar',
        updatedAt: NOW_ISO,
        days: {
          Sun: {
            Breakfast: ['Masala Dosa', 'Sambar', 'Peanut Chutney', 'Tea'],
            Lunch: ['Pulao', 'Shahi Paneer', 'Mix Raita', 'Naan', 'Jalebi'],
            Snacks: ['Aloo Patties', 'Tomato Sauce', 'Coffee'],
            Dinner: ['Dal Fry', 'Jeera Rice', 'Aloo Gobhi', 'Roti', 'Salad'],
          },
          Mon: {
            Breakfast: ['Aloo Puri', 'Achar', 'Tea'],
            Lunch: ['Rajma', 'Steamed Rice', 'Cabbage Matar', 'Roti', 'Curd'],
            Snacks: ['Bhel', 'Lemon Tea'],
            Dinner: ['Kadai Paneer', 'Dal Tadka', 'Rice', 'Tawa Roti'],
          },
          Tue: {
            Breakfast: ['Poha', 'Peanuts', 'Boiled Egg', 'Milk'],
            Lunch: ['Chole Rice', 'Aloo Jeera', 'Phulka Roti', 'Chaas'],
            Snacks: ['Samosa', 'Chai'],
            Dinner: ['Mix Veg', 'Yellow Dal', 'Rice', 'Roti', 'Kheer'],
          },
          Wed: {
            Breakfast: ['Idli Vada', 'Sambar', 'Coconut Chutney', 'Coffee'],
            Lunch: ['Kadhi Pakora', 'Steamed Rice', 'Bhindi Do Pyaza', 'Roti'],
            Snacks: ['Pasta Salad', 'Iced Tea'],
            Dinner: ['Matar Paneer', 'Dal Makhani', 'Rice', 'Tandoori Roti'],
          },
          Thu: {
            Breakfast: ['Pyaz Paratha', 'Curd', 'Tea'],
            Lunch: ['Toor Dal', 'Dum Aloo', 'Rice', 'Phulka Roti', 'Papad'],
            Snacks: ['Dhokla', 'Mint Chutney', 'Chai'],
            Dinner: ['Veg Kofta', 'Moong Dal', 'Jeera Rice', 'Roti', 'Fruit Custard'],
          },
          Fri: {
            Breakfast: ['Semolina Upma', 'Chutney', 'Boiled Egg', 'Tea'],
            Lunch: ['Black Chana', 'Lauki Sabzi', 'Rice', 'Roti', 'Raita'],
            Snacks: ['Maggi', 'Coffee'],
            Dinner: ['Paneer Butter Masala', 'Chicken Curry (Opt)', 'Dal', 'Naan', 'Rice'],
          },
          Sat: {
            Breakfast: ['Bread Omelette / Toast', 'Cornflakes', 'Tea'],
            Lunch: ['Khichdi', 'Aloo Bhaja', 'Dahi', 'Papad', 'Roti'],
            Snacks: ['Pav Bhaji', 'Tea'],
            Dinner: ['Chana Masala', 'Aloo Palak', 'Pulao', 'Roti', 'Ice Cream'],
          },
        },
      },
      {
        weekId: 'Week-02',
        weekLabel: 'Week 02 — Punjabi & Fusion Cycle',
        notes: 'Alternating menu for BH-02 North Wing',
        updatedBy: 'Dr. Neeraj Kumar',
        updatedAt: NOW_ISO,
        days: {
          Sun: {
            Breakfast: ['Amritsari Kulcha', 'Chana', 'Lassi'],
            Lunch: ['Veg Biryani', 'Burani Raita', 'Paneer Do Pyaza', 'Roti', 'Rasgulla'],
            Snacks: ['Chilli Potato', 'Coffee'],
            Dinner: ['Dal Makhani', 'Peas Pulao', 'Mix Veg', 'Butter Naan'],
          },
          Mon: {
            Breakfast: ['Mooli Paratha', 'Curd', 'Pickle', 'Tea'],
            Lunch: ['Dal Panchmel', 'Bhindi Masala', 'Rice', 'Roti', 'Salad'],
            Snacks: ['Bread Roll', 'Masala Chai'],
            Dinner: ['Palak Paneer', 'Arhar Dal', 'Rice', 'Tawa Roti'],
          },
          Tue: {
            Breakfast: ['Rava Idli', 'Sambar', 'Chutney', 'Milk'],
            Lunch: ['Pindi Chole', 'Jeera Rice', 'Puri', 'Buttermilk'],
            Snacks: ['Bhel Puri', 'Tea'],
            Dinner: ['Aloo Gobhi', 'Chana Dal', 'Rice', 'Phulka Roti', 'Seviyan'],
          },
          Wed: {
            Breakfast: ['Besan Chilla', 'Mint Chutney', 'Boiled Egg', 'Tea'],
            Lunch: ['Moong Dal', 'Gajar Aloo', 'Rice', 'Roti', 'Curd'],
            Snacks: ['Veg Burger', 'Ketchup', 'Cold Coffee'],
            Dinner: ['Chilli Paneer', 'Veg Fried Rice', 'Noodles', 'Manchurian'],
          },
          Thu: {
            Breakfast: ['Uttapam', 'Sambar', 'Coffee'],
            Lunch: ['Kala Chana', 'Soya Keema', 'Steamed Rice', 'Roti', 'Raita'],
            Snacks: ['Kachori', 'Tea'],
            Dinner: ['Malai Kofta', 'Yellow Dal', 'Jeera Rice', 'Roti', 'Halwa'],
          },
          Fri: {
            Breakfast: ['Cornflakes & Milk', 'Aloo Sandwich', 'Tea'],
            Lunch: ['Rajma Masala', 'Arbi Fry', 'Rice', 'Phulka Roti', 'Salad'],
            Snacks: ['Samosa Chaat', 'Chai'],
            Dinner: ['Egg Curry (Opt)', 'Shahi Paneer', 'Dal', 'Butter Roti', 'Rice'],
          },
          Sat: {
            Breakfast: ['Methi Thepla', 'Curd', 'Tea'],
            Lunch: ['Veg Tehri', 'Raita', 'Papad', 'Roti'],
            Snacks: ['Poha', 'Coffee'],
            Dinner: ['Mushroom Matar', 'Tadka Dal', 'Steamed Rice', 'Roti', 'Gulab Jamun'],
          },
        },
      },
    ],
  },
];
