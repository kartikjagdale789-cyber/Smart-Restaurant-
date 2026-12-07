export const FOOD_TYPE_OPTIONS = [
  { value: 'veg', label: 'Veg' },
  { value: 'non_veg', label: 'Non-Veg' },
  { value: 'vegan', label: 'Vegan' },
];

export const SPICE_LEVEL_OPTIONS = [
  'No Spice',
  'Mild',
  'Medium',
  'Spicy',
  'Extra Spicy',
];

export const ALLERGEN_OPTIONS = [
  'Milk / Dairy',
  'Peanuts',
  'Tree Nuts',
  'Gluten',
  'Soy',
  'Eggs',
  'Fish',
  'Shellfish',
  'Sesame',
];

export const KITCHEN_STATION_OPTIONS = [
  'Indian Kitchen',
  'Chinese Kitchen',
  'Pizza Station',
  'Beverage Counter',
  'Dessert Counter',
  'Grill & Burgers',
  'Main Kitchen',
];

export const TABLE_STATUS_OPTIONS = [
  { value: 'available', label: 'Available' },
  { value: 'occupied', label: 'Occupied' },
  { value: 'reserved', label: 'Reserved' },
  { value: 'cleaning', label: 'Cleaning' },
];

export const TABLE_STATUS_BADGE = {
  available: 'emerald',
  occupied: 'rose',
  reserved: 'amber',
  cleaning: 'blue',
};
