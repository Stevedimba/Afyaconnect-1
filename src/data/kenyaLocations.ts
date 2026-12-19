/**
 * Kenya 47 Counties and Constituent Sub-Counties / Constituencies
 * Official Administrative Boundaries under the Constitution of Kenya
 */

export interface CountyLocationData {
  code: string;
  name: string;
  fullName: string;
  capital: string;
  subCounties: string[];
}

export const KENYA_COUNTIES_DATA: CountyLocationData[] = [
  {
    code: '001',
    name: 'Mombasa',
    fullName: 'Mombasa County',
    capital: 'Mombasa City',
    subCounties: ['Changamwe', 'Jomvu', 'Kisauni', 'Nyali', 'Likoni', 'Mvita'],
  },
  {
    code: '002',
    name: 'Kwale',
    fullName: 'Kwale County',
    capital: 'Kwale',
    subCounties: ['Msambweni', 'Lungalunga', 'Matuga', 'Kinango'],
  },
  {
    code: '003',
    name: 'Kilifi',
    fullName: 'Kilifi County',
    capital: 'Kilifi',
    subCounties: ['Kilifi North', 'Kilifi South', 'Kaloleni', 'Rabai', 'Ganze', 'Malindi', 'Magarini'],
  },
  {
    code: '004',
    name: 'Tana River',
    fullName: 'Tana River County',
    capital: 'Hola',
    subCounties: ['Garsen', 'Galole', 'Bura'],
  },
  {
    code: '005',
    name: 'Lamu',
    fullName: 'Lamu County',
    capital: 'Lamu Island',
    subCounties: ['Lamu East', 'Lamu West'],
  },
  {
    code: '006',
    name: 'Taita Taveta',
    fullName: 'Taita Taveta County',
    capital: 'Mwatate',
    subCounties: ['Taveta', 'Wundanyi', 'Mwatate', 'Voi'],
  },
  {
    code: '007',
    name: 'Garissa',
    fullName: 'Garissa County',
    capital: 'Garissa',
    subCounties: ['Garissa Township', 'Balambala', 'Lagdera', 'Dadaab', 'Fafi', 'Ijara'],
  },
  {
    code: '008',
    name: 'Wajir',
    fullName: 'Wajir County',
    capital: 'Wajir',
    subCounties: ['Wajir North', 'Wajir East', 'Tarbaj', 'Wajir West', 'Eldas', 'Wajir South'],
  },
  {
    code: '009',
    name: 'Mandera',
    fullName: 'Mandera County',
    capital: 'Mandera',
    subCounties: ['Mandera West', 'Banissa', 'Mandera North', 'Mandera South', 'Mandera East', 'Lafey'],
  },
  {
    code: '010',
    name: 'Marsabit',
    fullName: 'Marsabit County',
    capital: 'Marsabit',
    subCounties: ['Moyale', 'North Horr', 'Saku', 'Laisamis'],
  },
  {
    code: '011',
    name: 'Isiolo',
    fullName: 'Isiolo County',
    capital: 'Isiolo',
    subCounties: ['Isiolo North', 'Isiolo South'],
  },
  {
    code: '012',
    name: 'Meru',
    fullName: 'Meru County',
    capital: 'Meru',
    subCounties: ['Igembe South', 'Igembe Central', 'Igembe North', 'Tigania West', 'Tigania East', 'North Imenti', 'Buuri', 'Central Imenti', 'South Imenti'],
  },
  {
    code: '013',
    name: 'Tharaka-Nithi',
    fullName: 'Tharaka-Nithi County',
    capital: 'Kathwana',
    subCounties: ['Maara', 'Chuka/Igambang\'ombe', 'Tharaka'],
  },
  {
    code: '014',
    name: 'Embu',
    fullName: 'Embu County',
    capital: 'Embu',
    subCounties: ['Manyatta', 'Runyenjes', 'Mbeere South', 'Mbeere North'],
  },
  {
    code: '015',
    name: 'Kitui',
    fullName: 'Kitui County',
    capital: 'Kitui',
    subCounties: ['Mwingi North', 'Mwingi West', 'Mwingi Central', 'Kitui West', 'Kitui Rural', 'Kitui Central', 'Kitui East', 'Kitui South'],
  },
  {
    code: '016',
    name: 'Machakos',
    fullName: 'Machakos County',
    capital: 'Machakos',
    subCounties: ['Masinga', 'Yatta', 'Kangundo', 'Matungulu', 'Kathiani', 'Mavoko (Athi River)', 'Machakos Town', 'Mwala'],
  },
  {
    code: '017',
    name: 'Makueni',
    fullName: 'Makueni County',
    capital: 'Wote',
    subCounties: ['Mbooni', 'Kilome', 'Kaiti', 'Makueni', 'Kibwezi West', 'Kibwezi East'],
  },
  {
    code: '018',
    name: 'Nyandarua',
    fullName: 'Nyandarua County',
    capital: 'Ol Kalou',
    subCounties: ['Kinangop', 'Kipipiri', 'Ol Kalou', 'Ol Jorok', 'Ndaragwa'],
  },
  {
    code: '019',
    name: 'Nyeri',
    fullName: 'Nyeri County',
    capital: 'Nyeri',
    subCounties: ['Tetu', 'Kieni', 'Mathira', 'Othaya', 'Mukurweini', 'Nyeri Town'],
  },
  {
    code: '020',
    name: 'Kirinyaga',
    fullName: 'Kirinyaga County',
    capital: 'Kerugoya/Kutus',
    subCounties: ['Mwea', 'Gichugu', 'Ndia', 'Kirinyaga Central'],
  },
  {
    code: '021',
    name: 'Murang\'a',
    fullName: 'Murang\'a County',
    capital: 'Murang\'a',
    subCounties: ['Kangema', 'Mathioya', 'Kiharu', 'Kigumo', 'Maragwa', 'Kandara', 'Gatanga'],
  },
  {
    code: '022',
    name: 'Kiambu',
    fullName: 'Kiambu County',
    capital: 'Kiambu',
    subCounties: ['Gatundu South', 'Gatundu North', 'Juja', 'Thika Town', 'Ruiru', 'Githunguri', 'Kiambu', 'Kiambaa', 'Kabete', 'Kikuyu', 'Limuru', 'Lari'],
  },
  {
    code: '023',
    name: 'Turkana',
    fullName: 'Turkana County',
    capital: 'Lodwar',
    subCounties: ['Turkana North', 'Turkana West', 'Turkana Central', 'Loima', 'Turkana South', 'Turkana East'],
  },
  {
    code: '024',
    name: 'West Pokot',
    fullName: 'West Pokot County',
    capital: 'Kapenguria',
    subCounties: ['Kapenguria', 'Sigor', 'Kacheliba', 'Pokot South'],
  },
  {
    code: '025',
    name: 'Samburu',
    fullName: 'Samburu County',
    capital: 'Maralal',
    subCounties: ['Samburu West', 'Samburu North', 'Samburu East'],
  },
  {
    code: '026',
    name: 'Trans Nzoia',
    fullName: 'Trans Nzoia County',
    capital: 'Kitale',
    subCounties: ['Kwanza', 'Endebess', 'Saboti', 'Kiminini', 'Cherangany'],
  },
  {
    code: '027',
    name: 'Uasin Gishu',
    fullName: 'Uasin Gishu County',
    capital: 'Eldoret',
    subCounties: ['Soy', 'Turbo', 'Moiben', 'Ainabkoi', 'Kapseret', 'Kesses'],
  },
  {
    code: '028',
    name: 'Elgeyo Marakwet',
    fullName: 'Elgeyo Marakwet County',
    capital: 'Iten',
    subCounties: ['Marakwet East', 'Marakwet West', 'Keiyo North', 'Keiyo South'],
  },
  {
    code: '029',
    name: 'Nandi',
    fullName: 'Nandi County',
    capital: 'Kapsabet',
    subCounties: ['Tinderet', 'Aldai', 'Nandi Hills', 'Chesumei', 'Emgwen', 'Mosop'],
  },
  {
    code: '030',
    name: 'Baringo',
    fullName: 'Baringo County',
    capital: 'Kabarnet',
    subCounties: ['Tiaty', 'Baringo North', 'Baringo Central', 'Baringo South', 'Mogotio', 'Eldama Ravine'],
  },
  {
    code: '031',
    name: 'Laikipia',
    fullName: 'Laikipia County',
    capital: 'Nanyuki',
    subCounties: ['Laikipia West', 'Laikipia East', 'Laikipia North'],
  },
  {
    code: '032',
    name: 'Nakuru',
    fullName: 'Nakuru County',
    capital: 'Nakuru City',
    subCounties: ['Molo', 'Njoro', 'Naivasha', 'Gilgil', 'Kuresoi South', 'Kuresoi North', 'Subukia', 'Rongai', 'Bahati', 'Nakuru Town West', 'Nakuru Town East'],
  },
  {
    code: '033',
    name: 'Narok',
    fullName: 'Narok County',
    capital: 'Narok',
    subCounties: ['Kilgoris', 'Emurua Dikirr', 'Narok North', 'Narok East', 'Narok South', 'Narok West'],
  },
  {
    code: '034',
    name: 'Kajiado',
    fullName: 'Kajiado County',
    capital: 'Kajiado',
    subCounties: ['Kajiado North (Ngong/Rongai)', 'Kajiado Central', 'Kajiado East (Kitengela)', 'Kajiado West', 'Kajiado South (Loitokitok)'],
  },
  {
    code: '035',
    name: 'Kericho',
    fullName: 'Kericho County',
    capital: 'Kericho',
    subCounties: ['Kipkelion East', 'Kipkelion West', 'Ainamoi', 'Bureti', 'Belgut', 'Sigowet/Soin'],
  },
  {
    code: '036',
    name: 'Bomet',
    fullName: 'Bomet County',
    capital: 'Bomet',
    subCounties: ['Sotik', 'Chepalungu', 'Bomet East', 'Bomet Central', 'Konoin'],
  },
  {
    code: '037',
    name: 'Kakamega',
    fullName: 'Kakamega County',
    capital: 'Kakamega',
    subCounties: ['Lugari', 'Likuyani', 'Malava', 'Lurambi', 'Navakholo', 'Mumias West', 'Mumias East', 'Matungu', 'Butere', 'Khwisero', 'Shinyalu', 'Ikolomani'],
  },
  {
    code: '038',
    name: 'Vihiga',
    fullName: 'Vihiga County',
    capital: 'Mbale',
    subCounties: ['Vihiga', 'Sabatia', 'Hamisi', 'Luanda', 'Emuhaya'],
  },
  {
    code: '039',
    name: 'Bungoma',
    fullName: 'Bungoma County',
    capital: 'Bungoma',
    subCounties: ['Mt. Elgon', 'Sirisia', 'Kabuchai', 'Bumula', 'Kanduyi', 'Webuye West', 'Webuye East', 'Kimilili', 'Tongaren'],
  },
  {
    code: '040',
    name: 'Busia',
    fullName: 'Busia County',
    capital: 'Busia',
    subCounties: ['Teso North', 'Teso South', 'Nambale', 'Matayos', 'Butula', 'Funyula', 'Budalangi'],
  },
  {
    code: '041',
    name: 'Siaya',
    fullName: 'Siaya County',
    capital: 'Siaya',
    subCounties: ['Ugenya', 'Ugunja', 'Alego Usonga', 'Gem', 'Bondo', 'Rarieda'],
  },
  {
    code: '042',
    name: 'Kisumu',
    fullName: 'Kisumu County',
    capital: 'Kisumu City',
    subCounties: ['Kisumu Central', 'Kisumu East', 'Kisumu West', 'Seme', 'Nyando', 'Muhoroni', 'Nyakach'],
  },
  {
    code: '043',
    name: 'Homa Bay',
    fullName: 'Homa Bay County',
    capital: 'Homa Bay',
    subCounties: ['Kasipul', 'Kabondo Kasipul', 'Karachuonyo', 'Rangwe', 'Homa Bay Town', 'Ndhiwa', 'Suba North', 'Suba South'],
  },
  {
    code: '044',
    name: 'Migori',
    fullName: 'Migori County',
    capital: 'Migori',
    subCounties: ['Rongo', 'Awendo', 'Suna East', 'Suna West', 'Uriri', 'Nyatike', 'Kuria West', 'Kuria East'],
  },
  {
    code: '045',
    name: 'Kisii',
    fullName: 'Kisii County',
    capital: 'Kisii',
    subCounties: ['Bonchari', 'South Mugirango', 'Bomachoge Borabu', 'Bobasi', 'Bomachoge Chache', 'Nyaribari Masaba', 'Nyaribari Chache', 'Kitutu Chache North', 'Kitutu Chache South'],
  },
  {
    code: '046',
    name: 'Nyamira',
    fullName: 'Nyamira County',
    capital: 'Nyamira',
    subCounties: ['Kitutu Masaba', 'West Mugirango', 'North Mugirango', 'Borabu'],
  },
  {
    code: '047',
    name: 'Nairobi',
    fullName: 'Nairobi County',
    capital: 'Nairobi City',
    subCounties: [
      'Westlands',
      'Dagoretti North',
      'Dagoretti South',
      'Lang\'ata',
      'Kibra',
      'Roysambu',
      'Kasarani',
      'Ruaraka',
      'Embakasi South',
      'Embakasi North',
      'Embakasi Central',
      'Embakasi East',
      'Embakasi West',
      'Makadara',
      'Kamukunji',
      'Starehe',
      'Mathare',
    ],
  },
];

// All 47 Counties in alphabetical order or by code
export const KENYA_COUNTIES: string[] = KENYA_COUNTIES_DATA.map((c) => c.fullName);

// Mapping of County full name and short name to sub-counties
export const KENYA_SUB_COUNTIES: Record<string, string[]> = {};
KENYA_COUNTIES_DATA.forEach((c) => {
  KENYA_SUB_COUNTIES[c.fullName] = c.subCounties;
  KENYA_SUB_COUNTIES[c.name] = c.subCounties;
});

/**
 * Get sub-counties for any county name format (e.g. "Nairobi County" or "Nairobi")
 */
export function getSubCountiesForCounty(countyName: string): string[] {
  if (!countyName) return [];
  const clean = countyName.trim();
  if (KENYA_SUB_COUNTIES[clean]) {
    return KENYA_SUB_COUNTIES[clean];
  }
  const cleanWithCounty = clean.toLowerCase().endsWith('county') ? clean : `${clean} County`;
  const found = KENYA_COUNTIES_DATA.find(
    (c) =>
      c.fullName.toLowerCase() === clean.toLowerCase() ||
      c.name.toLowerCase() === clean.toLowerCase() ||
      c.fullName.toLowerCase() === cleanWithCounty.toLowerCase()
  );
  return found ? found.subCounties : [];
}

/**
 * Common popular commercial & residential estates / neighborhood presets per major sub-county
 */
export const SUB_COUNTY_ESTATES_PRESETS: Record<string, string[]> = {
  'Westlands': ['Westlands Commercial Area', 'Parklands', 'Sarid / Mpaka Road', 'Rhapta Road', 'Highridge', 'Mountain View', 'Spring Valley'],
  'Dagoretti North': ['Kilimani', 'Hurlingham', 'Kileleshwa', 'Lavington', 'Kawangware'],
  'Dagoretti South': ['Riruta', 'Waithaka', 'Uthiru', 'Mutuini', 'Ngando'],
  'Lang\'ata': ['Lang\'ata', 'Karen', 'Nairobi West', 'South C', 'Mugumo-ini'],
  'Kibra': ['Woodley / Kenyatta Golf Course', 'Makina', 'Lindi', 'Laini Saba'],
  'Roysambu': ['Roysambu', 'Zimmerman', 'Kahawa West', 'Garden Estate', 'Thome'],
  'Kasarani': ['Clay City', 'Mwiki', 'Kasarani Sports View', 'Njiru', 'Hunters'],
  'Ruaraka': ['Baba Dogo', 'Utalii', 'Mathare North', 'Lucky Summer'],
  'Embakasi South': ['Imara Daima', 'Pipeline', 'Kware', 'Mukuru kwa Njenga'],
  'Embakasi North': ['Dandora Area 1', 'Dandora Area 2', 'Dandora Area 3', 'Kariobangi North'],
  'Embakasi Central': ['Kayole North', 'Kayole Central', 'Kayole South', 'Komarock'],
  'Embakasi East': ['Utawala', 'Embakasi Village', 'Mihango', 'Donholm / Greenfields'],
  'Embakasi West': ['Umoja 1', 'Umoja 2', 'Mowlem', 'Kariobangi South'],
  'Makadara': ['Makongeni', 'Maringo / Hamza', 'Harambee', 'Viwandani'],
  'Kamukunji': ['Eastleigh North', 'Eastleigh South', 'Pumwani', 'California', 'Gikomba'],
  'Starehe': ['Central Business District (CBD)', 'Ngara', 'Pangani', 'Ziwani / Kariokor', 'Landi Mawe'],
  'Mathare': ['Mlango Kubwa', 'Kiamaiko', 'Ngei', 'Hospital'],
  'Nyali': ['Nyali Links', 'Cinemax / Kongowea', 'Mkomani', 'Frere Town', 'Bamburi'],
  'Mvita': ['Mombasa Island CBD', 'Old Town', 'Ganjoni', 'Tudor', 'Majengo'],
  'Kisauni': ['Kisauni', 'Bamburi', 'Mwakirunge', 'Mtopanga'],
  'Likoni': ['Likoni Ferry Area', 'Mtongwe', 'Shika Adabu', 'Bofu'],
  'Kisumu Central': ['Kisumu CBD', 'Milimani', 'Kondele', 'Market / Stadium', 'Nyalenda'],
  'Kisumu East': ['Manyatta', 'Kajulu', 'Kolwa East', 'Kolwa Central'],
  'Naivasha': ['Naivasha Town CBD', 'Lake View', 'Hell\'s Gate', 'Mai Mahiu', 'Biashara'],
  'Nakuru Town East': ['Nakuru CBD', 'Section 58', 'Free Area', 'Milimani', 'Biashara'],
  'Nakuru Town West': ['Kaptembwa', 'London', 'Shabab', 'Barut'],
  'Thika Town': ['Thika CBD', 'Section 9', 'Makongeni', 'Landless', 'Ngoingwa'],
  'Ruiru': ['Ruiru Town', 'Kahawa Sukari', 'Kahawa Wendani', 'Membley', 'Kihunguro', 'Kamiti'],
  'Juja': ['Juja Town (JKUAT Area)', 'Kalimoni', 'Witeithie', 'Mirimaini'],
  'Kiambu': ['Kiambu Town', 'Ting\'ang\'a', 'Ndumberi', 'Riabai'],
  'Kikuyu': ['Kikuyu Town', 'Sigona', 'Thogoto', 'Karai', 'Nachu'],
  'Kapseret': ['Eldoret Town South', 'Langas', 'Simat', 'Kipkenyo'],
  'Ainabkoi': ['Eldoret CBD East', 'Kapsoya', 'Kaptagat'],
  'Turbo': ['Huruma', 'Eldoret West', 'Turbo Town'],
  'Machakos Town': ['Machakos CBD', 'Muthwani', 'Mua Hills', 'Kalama'],
  'Mavoko (Athi River)': ['Athi River Town', 'Mlolongo', 'Syokimau', 'Katani', 'Kinanie'],
  'Kajiado North (Ngong/Rongai)': ['Ongata Rongai', 'Ngong Town', 'Kiserian', 'Nkoroi', 'Matasia'],
  'Kajiado East (Kitengela)': ['Kitengela Town', 'Isinya', 'Oloosirkon / Sholinke', 'Kenyawa-Poka'],
  'Malindi': ['Malindi Town CBD', 'Shella', 'Watamu', 'Ganda'],
};
