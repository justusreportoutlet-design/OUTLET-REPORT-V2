import type { MenuDescriptionEntry } from '../utils/competencyMateri';

export interface DefaultNpdSeedItem {
  menuItemId: string;
  displayName: string;
  entry: Omit<MenuDescriptionEntry, 'updatedAt'>;
}

export const DEFAULT_NPD_SEED_LIST: DefaultNpdSeedItem[] = [
  {
    menuItemId: 'ms_30_pasta_lovers_rigatoni_spicy_pesto_with_herbs_chi',
    displayName: 'Rigatoni Pesto Spicy Herbs Chicken',
    entry: {
      description:
        'Rigatoni toasted with spicy pesto sauce and herbs breaded boneless chicken leg topped with Grana Padano cheese',
      alatSaji: 'Oval Plate, Cutleries (Fork, Spoon)',
      criticalPoint: [
        'Grana Padano cheese diletakkan di bagian tengah diatas pasta rigatoni dan di atas herbs crispy chicken',
        'Green oil, cheese oil ditambahkan sesuai standar plating.',
        'Lemon bistecca dan daun thyme harus disertakan sebagai garnish.',
      ].join('\n'),
      photoDataUrl: '/assets/npd/01_rigatoni_pesto_spicy_herbs_chicken.jpg',
    },
  },
  {
    menuItemId: 'ms_28_pasta_lovers_pappardelle_aglio_olio_smoked_duck',
    displayName: 'Pappardelle Aglio Olio Smoked Duck',
    entry: {
      description:
        'Sauteed pappardelle with smoked duck breast (7 slices) served with grana padano cheese',
      alatSaji: 'Oval Plate, Cutleries (Fork, Spoon)',
      criticalPoint: [
        'Smoked duck breast disajikan sebanyak 7 irisan.',
        'Green oil, cheese oil ditambahkan sesuai standar plating.',
        'Grana Padano cheese diletakkan di bagian tengah, di atas pappardelle.',
      ].join('\n'),
      photoDataUrl: '/assets/npd/02_pappardelle_aglio_olio_smoked_duck.jpg',
    },
  },
  {
    menuItemId: 'ms_33_pasta_lovers_papardelle_crema_con_dory',
    displayName: 'Pappardelle Crème con Dory',
    entry: {
      description:
        'Pappardelle pasta, beef rasher, cook in creamy grana padano cheese sauce topped with crispy herb-breaded dory fillet',
      alatSaji: 'Oval Plate, Cutleries (Fork, Spoon)',
      criticalPoint: 'Saus harus memiliki tekstur creamy sesuai standar menu.',
      photoDataUrl: '/assets/npd/03_pappardelle_creme_con_dory.jpg',
    },
  },
  {
    menuItemId: 'ms_32_pasta_lovers_baked_rigatoni_al_ragout',
    displayName: 'Baked Rigatoni Al Ragù',
    entry: {
      description:
        'Rigatoni served with Bolognese sauce, Mozzarella cheese and Grana Padano cheese, gratinated until golden and bubbly. Served with freshly garlic baguette and a sprinkle of parsley.',
      alatSaji: 'Oval Plate, Cutleries (Fork, Spoon)',
      criticalPoint: [
        'Pastikan keju tidak bergeser atau meleleh hingga jatuh dari hidangan.',
        'Informasikan kepada tamu bahwa piring dalam kondisi panas karena hidangan dipanggang menggunakan oven.',
      ].join('\n'),
      photoDataUrl: '/assets/npd/04_baked_rigatoni_al_ragu.jpg',
    },
  },
  {
    menuItemId: 'ms_12_lightmeal_korean_chicken_bites',
    displayName: 'Korean Chicken Bites',
    entry: {
      description:
        'Deep-fried boneless chicken leg coated in herb breadcrumbs (8 pcs), served with Korean barbecue sauce',
      alatSaji: 'Salad Bowl, Cutleries (Fork, Knife)',
      criticalPoint: [
        'Gunakan salad bowl sebagai alat saji.',
        'Pastikan jumlah ayam sebanyak 8 potong.',
        'Taburkan wijen putih pada Korean barbecue sauce.',
        'Garnis daun coriander di kiri dan kanan sajian',
      ].join('\n'),
      photoDataUrl: '/assets/npd/05_korean_chicken_bites.jpg',
    },
  },
  {
    menuItemId: 'ms_34_kidsmeal_japanese_beef_egg',
    displayName: 'Japanese Beef & Egg',
    entry: {
      description:
        'Saikoro beef (8 pcs) in teriyaki sauce with an omelet, served with Japanese rice.',
      alatSaji: 'Pasta Plate, Cutleries (Fork, Spoon)',
      criticalPoint: [
        'Taburkan wijen hitam di atas silky scrambled egg.',
        'Pastikan wijen putih pada beef tersaji sesuai standar.',
        'Tambahkan daun parsley sebagai garnish.',
      ].join('\n'),
      photoDataUrl: '/assets/npd/06_japanese_beef_egg.jpg',
    },
  },
  {
    menuItemId: 'ms_91_western_delight_chicken_parmigiana',
    displayName: 'Chicken Parmigiana',
    entry: {
      description:
        'Deep-fried boneless chicken breast coated in herb breadcrumbs, topped with tomato sauce, mozzarella, and Grana Padano cheese, served with French fries',
      alatSaji: 'Oval Plate, Cutleries (Fork, Knife)',
      criticalPoint: [
        'Panaskan Parmigiana sauce selama 20 detik hingga berbuih.',
        'Taburkan Grana Padano pada bagian yang tidak tertutup oleh mozarela cheese Parmigiana sauce.',
        'Tambahkan chopped parsley sebagai garnish (sudah dr kitchen)',
      ].join('\n'),
      photoDataUrl: '/assets/npd/07_chicken_parmigiana.jpg',
    },
  },
  {
    menuItemId: 'ms_54_prime_steak_selection_japanese_yakiniku_striploi',
    displayName: 'Japanese Yakiniku Striploin Wagyu MB5+',
    entry: {
      description:
        '250 g Australian Wagyu MB5+ striploin grilled Japanese-style, served with wakame salad, Japanese rice, an onsen egg, yakiniku sauce, roasted sesame dressing, and teriyaki sauce',
      alatSaji:
        'Wooden NPD, Skillet Kotak, plate melamine kotak, sauce dish, rice bowl, Cutleries (Fork, Knife, Chopped Stick)',
      criticalPoint: [
        'Onsen egg disajikan sebagai dipping untuk daging.',
        'Roasted sesame dressing digunakan sebagai campuran wakame salad.',
      ].join('\n'),
      photoDataUrl: '/assets/npd/08_japanese_yakiniku_striploin_wagyu_mb5.jpg',
    },
  },
  {
    menuItemId: 'ms_76_specialty_steak_aussie_lamb_rack_300gr',
    displayName: 'Aussie Lamb Rack 300 g',
    entry: {
      description:
        '300 g pan-seared lamb rack served with roasted garlic and Café de Paris butter',
      alatSaji:
        'Papan Skillet, Skillet Kotak, Souffle dish, basket, papan sauce, sloki 40ml, Cutleries (Fork, Knife)',
      criticalPoint: [
        'Atur posisi lamb rack dengan bagian tulang menghadap ke atas dan terlihat jelas.',
        'Garnish "roasted garlic" diganti dengan fried garlic seperti specialty steak lainnya',
      ].join('\n'),
      photoDataUrl: '/assets/npd/09_aussie_lamb_rack_300g.jpg',
    },
  },
  {
    menuItemId: 'ms_8_salad_baby_cos_caesar_salad',
    displayName: 'Baby Cos Caesar Salad',
    entry: {
      description:
        'Organic baby cos lettuce with grilled boneless chicken breast, boiled egg, Caesar dressing, and Grana Padano cheese, served with buttered garlic bread.',
      alatSaji: 'Pasta Bowl, Cutleries (Fork, Knife)',
      criticalPoint: [
        'Gunakan piring yang sudah didinginkan.',
        'Tata setiap condiment sesuai standar plating pada gambar referensi.',
      ].join('\n'),
      photoDataUrl: '/assets/npd/10_baby_cos_caesar_salad.jpg',
    },
  },
  {
    menuItemId: 'ms_74_specialty_steak_american_mix_grill',
    displayName: 'American Mix Grill',
    entry: {
      description:
        'Grain-fed Australian sirloin, lamb rack, chicken breast, and beef bratwurst sausage, grilled and served together.',
      alatSaji: 'Dinner Plate, Cutleries (Fork, Knife)',
      criticalPoint:
        'Atur lamb rack dengan posisi tulang menghadap ke atas, di atas sosis untuk tulang lambnya',
      photoDataUrl: '/assets/npd/11_american_mix_grill.jpg',
    },
  },
  {
    menuItemId: 'ms_92_western_delight_royale_beef_cordon_bleu',
    displayName: 'Royale Beef Cordon Bleu',
    entry: {
      description:
        'Deep fried herbs breaded Australian beef tenderloin stuffed with mozzarella cheese and served with grated grana padano cheese, choices of potatoes, and creamy royale mushroom sauce',
      alatSaji: 'Oval Plate, Cutleries (Fork, Knife)',
      criticalPoint: [
        'Pastikan mozzarella di bagian dalam meleleh dengan baik.',
        'Green oil ditambahkan sesuai standar plating.',
      ].join('\n'),
      photoDataUrl: '/assets/npd/12_royale_beef_cordon_bleu.jpg',
    },
  },
  {
    menuItemId: 'ms_144_matcha_ceremonial_matcha_latte',
    displayName: 'Ceremonial Matcha Latte',
    entry: {
      description: 'Ceremonial matcha with oatmilk, heavy cream and sweet creamer',
      tasteNote: 'Medium sweet, creamy',
      alatSaji:
        'Rubber Coaster (logo justus menghadap customer), Straw Bubble (di sebelah kanan cutleries)',
      criticalPoint: [
        'Tidak bisa less ice / no ice',
        'Bisa less sweet / no sweet (mengurangi / menghilangkan sweet creamer)',
        'Bisa add on sweet creamer / simple syrup',
        'Disarankan untuk di aduk terlebih dahulu sebelum di minum',
        'Based milk / susu menggunakan oat (tidak bisa diganti dengan freshmilk)',
      ].join('\n'),
      photoDataUrl: '/assets/npd/13_ceremonial_matcha_latte.jpg',
    },
  },
  {
    menuItemId: 'ms_145_matcha_ceremonial_matcha_berry_latte',
    displayName: 'Ceremonial Berry Matcha Latte',
    entry: {
      description:
        'Ceremonial matcha with oatmilk, heavy cream and strawberry jam',
      tasteNote: 'Medium sweet, creamy',
      alatSaji:
        'Rubber Coaster (logo justus menghadap customer), Straw Bubble (di sebelah kanan cutleries)',
      criticalPoint: [
        'Tidak bisa less ice / no ice',
        'Tidak bisa less sugar / no sugar (manis hanya dari strawberry jam tanpa gula tambahan)',
        'Disarankan untuk di aduk terlebih dahulu sebelum di minum',
        'Based milk / susu menggunakan oat (tidak bisa diganti dengan freshmilk)',
      ].join('\n'),
      photoDataUrl: '/assets/npd/14_ceremonial_berry_matcha_latte.jpg',
    },
  },
  {
    menuItemId: 'ms_132_mocktail_yuzu_breeze',
    displayName: 'Yuzu Breeze',
    entry: {
      description:
        'Yuzu with oleo navel orange, thyme leaf mixed with Earl Grey tea, and freshness from cranberry syrup',
      tasteNote: 'Sweet, Sour, Refreshing',
      alatSaji:
        'Rubber Coaster (logo justus menghadap customer), Disajikan tanpa straw',
      criticalPoint: [
        'Tidak bisa less ice / no ice',
        'Bisa less sugar / no sugar',
      ].join('\n'),
      photoDataUrl: '/assets/npd/15_yuzu_breeze.jpg',
    },
  },
  {
    menuItemId: 'ms_169_coffee_tiramisu_oat_latte',
    displayName: 'Tiramisu Oat Latte',
    entry: {
      description:
        'White chocolate & mur syrup, oat milk, heavy cream, full arabica espresso, tiramisu sauce and choco honeycomb garnish',
      tasteNote: 'Sweet, creamy, medium bitter',
      alatSaji:
        'Rubber Coaster (logo justus menghadap customer), Disajikan dengan straw logo',
      criticalPoint: [
        'Tidak bisa less ice / no ice',
        'Tidak bisa less sugar / no sugar',
        'Cara meminum bisa di aduk ataupun diminum secara langsung',
        'Based milk / susu menggunakan oat (tidak bisa diganti dengan freshmilk)',
      ].join('\n'),
      photoDataUrl: '/assets/npd/16_tiramisu_oat_latte.jpg',
    },
  },
  {
    menuItemId: 'ms_126_dessert_parfait_choco_berry',
    displayName: 'Parfait Choco Berry',
    entry: {
      description:
        'Dice of brownies with mixture of chocolate and berry sauce topped with vanilla ice cream, granola and fresh strawberry',
      tasteNote: 'Sweet, Sour, Creamy, Refreshing',
      alatSaji: [
        'Wooden tray (logo justus di sebelah kanan customer)',
        'Sauce pan (handle menghadap ke kanan arah jam 4)',
        'Tea spoon + tissue pop up (handle spoon menghadap ke atas arah jam 6)',
      ].join('\n'),
      criticalPoint: [
        'Pastikan garnish lengkap (strawberry, granola, daun thyme dan choco decor)',
        'Ice cream tidak bisa diganti dengan rasa coklat / strawberry',
        'Garnish choco decor di belakang ice cream',
        'Bisa come first / after meal',
      ].join('\n'),
      photoDataUrl: '/assets/npd/17_parfait_choco_berry.jpg',
    },
  },
];

export const DEFAULT_NPD_SEED_MAP: Record<string, DefaultNpdSeedItem> =
  Object.fromEntries(DEFAULT_NPD_SEED_LIST.map((item) => [item.menuItemId, item]));
