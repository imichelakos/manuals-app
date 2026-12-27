import type { Lexicon } from './types';

/** Αγγλικά. */
export const en: Lexicon = {
  receipt: {
    document: ['RECEIPT', 'INVOICE', 'TOTAL', 'VAT', 'TAX', 'SUBTOTAL', 'CASH'],
    total: ['TOTAL'],
    partial: ['SUBTOTAL'],
    tax: ['VAT'],
    company: ['LTD'],
    notStore: ['RECEIPT', 'INVOICE', 'WWW'],
    serial: ['S\\s?\\/\\s?N', 'SERIAL(?:\\s?(?:NO|NR|NUMBER))?', 'IMEI'],
  },
  categories: {
    kitchen: ['refrigerator', 'fridge', 'freezer', 'oven', 'hob', 'cooker', 'dishwasher', 'microwave', 'coffee', 'espresso', 'kettle', 'toaster', 'blender', 'mixer', 'airfryer', 'fryer'],
    laundry: ['washing machine', 'washer', 'dryer', 'tumble', 'iron', 'vacuum', 'steam cleaner'],
    av: ['television', 'tv', 'soundbar', 'speaker', 'headphones', 'earbuds', 'projector', 'receiver', 'camera'],
    computing: ['laptop', 'notebook', 'computer', 'smartphone', 'phone', 'tablet', 'monitor', 'printer', 'router', 'keyboard', 'mouse', 'modem'],
    climate: ['air conditioner', 'conditioner', 'dehumidifier', 'heater', 'boiler', 'fan', 'heat pump', 'thermostat'],
    tools: ['drill', 'saw', 'grinder', 'sander', 'lawn mower', 'mower', 'pressure washer', 'trimmer', 'screwdriver', 'chainsaw', 'flashlight', 'torch', 'headlamp', 'lantern'],
    care: ['shaver', 'hair dryer', 'toothbrush', 'epilator', 'trimmer', 'blood pressure', 'scale', 'thermometer'],
    kids: ['stroller', 'car seat', 'toy', 'console', 'lego', 'baby'],
    smart: ['smart plug', 'smart home', 'hub', 'doorbell', 'alarm', 'sensor'],
    vehicle: ['car', 'bicycle', 'bike', 'scooter', 'motorcycle', 'dashcam'],
    furniture: ['assembly instructions', 'wardrobe', 'bed', 'desk', 'chair', 'shelf'],
  },
  groups: {
    large: ['refrigerator', 'fridge', 'freezer', 'washing machine', 'washer', 'dryer', 'dishwasher', 'oven', 'cooker', 'range', 'air conditioner', 'boiler', 'heat pump'],
    electronics: ['television', 'tv', 'phone', 'smartphone', 'laptop', 'notebook', 'computer', 'tablet', 'monitor', 'printer', 'router', 'modem', 'console', 'camera', 'headphones', 'earbuds', 'speaker', 'soundbar', 'smartwatch', 'watch', 'projector'],
    unpowered: ['furniture', 'wardrobe', 'bed', 'chair', 'shelf', 'desk', 'stroller', 'car seat'],
  },
  cooling: ['fridge', 'freezer', 'refrigerator', 'air condition', 'dehumidifier', 'heat pump'],
  lamps: ['lamp', 'bulb'],
};
