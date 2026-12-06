KEDAY VERI DOSYALARI (JSON) DUZENLEME REHBERI
=============================================

Bu klasordeki JSON dosyalari sayesinde kod yazmadan yeni yemekler,
market esyalari, sevgi animasyonlari ve uyku sahneleri ekleyebilir
veya mevcut fiyatlari/isimleri ozellestirebilirsiniz.

1) market.json
   - "marketItems" dizisindeki esyalarin fiyatini ("price"), adini ("name"),
     aciklamasini ("desc") veya ikonunu ("icon") degistirebilirsiniz.
   - "slot": "aura" (val: 1..5), "gear" (val: 1..2), "bed" (val: 1)

2) foods.json
   - "foods" dizisine yeni bir yemek ekleyebilirsiniz:
     { "idx": 24, "id": "tiramisu", "price": 45, "icon": "cake",
       "name": "Italyan Tiramisu", "cat": "Tatli & Pasta", "hot": false,
       "group": "fork", "meshPreset": "strawberry_cake",
       "bubble": "Kahveli tiramisu harika! :cake:" }
   - "group" degerleri: "bowl", "twohand", "skewer", "fork", "cone", "drink"
   - "eatingAnimations" dizisinde yeni yeme stilleri tanimlayabilirsiniz.

3) life_animations.json
   - "affectionAnimations": "motionPreset" (0..11) secerek yeni sevgi sahneleri
   - "bedSleepAnimations": "posePreset" (0..7) secerek yeni uyku sahneleri
   - "moodSleepBubbles": Mutluluk durumuna gore otomatik uyku konusma balonlari

4) Ozel Vektor Semboller (:ikon_adi:)
   Konusma balonlarinda veya "icon" alaninda su ozel sembol adlarini
   kullanabilirsiniz (emoji yerine Keday'in kendi SVG sembolleri cizilir):
   coin, heart, heart_spark, sparkle, star, sakura, lightning, flame,
   snowflake, crown, halo, bed, moon, zzz, sun, sunrise, gift, trophy,
   ramen, sushi, onigiri, dango, taiyaki, takoyaki, bento, curry, cake,
   donut, ice_cream, parfait, macaron, chocolate, pudding, pizza, burger,
   doner, lahmacun, baklava, boba_tea, milk, matcha, watermelon, hand_pat,
   kiss, blush, hug, cushion, paw, dress, pompom, rose, pillow, cycle, blanket
