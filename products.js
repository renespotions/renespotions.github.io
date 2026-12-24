// ============================================================
//  PRODUCT LIST — edit this file to change what the site shows.
//
//  To add a product, copy one { ... } block, paste it below the
//  last one (keep the comma between blocks), and change the text.
//
//  image:    put the photo in the "images" folder, then write its
//            file name here, e.g. "images/lavender-lotion.jpg".
//            If the photo is missing, a placeholder is shown.
//  category: any word you like; filter buttons are made from these.
//
//  Each product also has Chinese versions of its text (the fields
//  ending in _zh). If you change the English, change those too,
//  or the Chinese page will show the old text.
// ============================================================

const PRODUCTS = [
  {
    name: "Calendula Rose Facial Moisturizer",
    category: "Face & Body",
    image: "images/calendula-rose-moisturizer.jpg",
    model3d: "calendula-rose",   // 3D model in viewer3d.js
    description:
      "A gentle, nourishing cream for face and body. Soothing calendula and fragrant rose water leave skin soft, calm and hydrated.",
    ingredients:
      "Organic rose water, organic extra virgin olive oil infused with calendula flowers, emulsifying wax, organic vitamin E oil, preservative (for freshness)",
    // 中文 (Traditional Chinese)
    name_zh: "金盞花玫瑰臉部保濕霜",
    category_zh: "臉部與身體",
    description_zh: "溫和滋養的乳霜，適用於臉部與身體。舒緩的金盞花搭配芬芳的玫瑰花水，讓肌膚柔嫩、平穩且水潤。",
    ingredients_zh: "有機玫瑰花水、以金盞花浸泡的有機特級初榨橄欖油、乳化蠟、有機維生素E油、防腐劑（保持新鮮）",
  },
  {
    name: "Lemon Aloe Honey Facial Moisturizer",
    category: "Face & Body",
    image: "images/lemon-aloe-honey-moisturizer-2.jpg",
    model3d: "lemon-aloe-honey",   // 3D model in viewer3d.js
    description:
      "A bright, refreshing cream made with freshly harvested aloe vera from our own plants, raw manuka honey and a touch of organic lemon to leave skin soft, smooth and glowing.",
    ingredients:
      "Freshly harvested aloe vera gel, sunflower seed oil, vegetable glycerin, raw unpasteurized manuka honey, organic lemon peel extract, organic vitamin E oil, emulsifying wax, preservative (for freshness)",
    // 中文 (Traditional Chinese)
    name_zh: "檸檬蘆薈蜂蜜臉部保濕霜",
    category_zh: "臉部與身體",
    description_zh: "清新明亮的乳霜，採用自家栽種、新鮮採收的蘆薈，搭配生麥蘆卡蜂蜜與少許有機檸檬，讓肌膚柔嫩、光滑、透亮。",
    ingredients_zh: "新鮮採收的蘆薈凝膠、葵花籽油、植物甘油、未經巴氏殺菌的生麥蘆卡蜂蜜、有機檸檬皮萃取物、有機維生素E油、乳化蠟、防腐劑（保持新鮮）",
  },
  {
    name: "Tallow Moisturizing Balm with Sunscreen",
    category: "Sun Care",
    image: "images/tallow-balm-2.jpg",
    model3d: "tallow-balm",   // 3D model in viewer3d.js
    description:
      "A rich, deeply nourishing balm made with grass-fed beef tallow and organic virgin coconut oil, with non-nano zinc oxide for everyday sun protection (estimated SPF 30).",
    ingredients:
      "Grass-fed beef tallow, organic virgin coconut oil, non-nano zinc oxide, carrot seed oil, organic red raspberry seed oil, beeswax, organic vitamin E oil",
    // 中文 (Traditional Chinese)
    name_zh: "牛脂防曬保濕膏",
    category_zh: "防曬護理",
    description_zh: "質地豐潤、深層滋養的保濕膏，以草飼牛脂與有機初榨椰子油製成，並添加非奈米氧化鋅，提供日常防曬（估計 SPF 30）。",
    ingredients_zh: "草飼牛脂、有機初榨椰子油、非奈米氧化鋅、胡蘿蔔籽油、有機紅覆盆子籽油、蜂蠟、有機維生素E油",
  },
  {
    name: "Aloe Mint After Sun Lotion",
    category: "Sun Care",
    image: "images/aloe-mint-after-sun-2.jpg",
    model3d: "aloe-mint",   // 3D model in viewer3d.js
    description:
      "A cool, soothing lotion for sun-kissed skin, made with fresh aloe from our garden and refreshing spearmint. Comes in a refillable airless pump bottle.",
    ingredients:
      "Distilled water, fresh homegrown aloe vera gel, sunflower seed oil infused with spearmint, emulsifying wax, peppermint essential oil, preservative (for freshness)",
    // 中文 (Traditional Chinese)
    name_zh: "蘆薈薄荷曬後乳液",
    category_zh: "防曬護理",
    description_zh: "清涼舒緩的乳液，專為日曬後的肌膚設計，採用自家花園的新鮮蘆薈與清新的綠薄荷。採用可重複填充的真空按壓瓶。",
    ingredients_zh: "蒸餾水、自家種植的新鮮蘆薈凝膠、以綠薄荷浸泡的葵花籽油、乳化蠟、胡椒薄荷精油、防腐劑（保持新鮮）",
  },
  {
    name: "Lip Moisturizer",
    category: "Lips",
    image: "images/lip-moisturizer-2.jpg",
    model3d: "lip-moisturizer",   // 3D model in viewer3d.js
    description:
      "A rich, silky balm that keeps lips soft and protected all day, made with aloe and a blend of nourishing plant oils and butters.",
    ingredients:
      "Organic aloe vera gel infused in low-heat cooked organic grape seed oil, organic avocado oil, organic white beeswax, organic mango butter, carrot seed oil, organic vitamin E oil",
    // 中文 (Traditional Chinese)
    name_zh: "護唇膏",
    category_zh: "唇部護理",
    description_zh: "豐潤絲滑的護唇膏，以蘆薈調和多種滋養植物油與植物脂，全天候保持雙唇柔軟並加以呵護。",
    ingredients_zh: "有機蘆薈凝膠（以低溫熬製的有機葡萄籽油浸泡）、有機酪梨油、有機白蜂蠟、有機芒果脂、胡蘿蔔籽油、有機維生素E油",
  },
];
