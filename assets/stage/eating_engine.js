// ============================================================================
// Keday 3D Gourmet Food & 42-Animation Eating Engine
// - 24 Distinct 3D Sculpted Procedural Gourmet Foods (FOOD_CATALOG)
// - 42 Distinct Multi-Phase 3D Eating Animations (EATING_ANIMATIONS)
//   with anatomical arm/forearm/wrist solver, mouth chewing ('aa'/'oh'),
//   steam wisps, crumbs, progressive bite-shrinking & cute Turkish bubbles!
// ============================================================================

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ── 1. 24 Gourmet Foods Catalog ─────────────────────────────────────────────
export const FOOD_CATALOG = [
  { id: 'ramen',           idx: 0,  emoji: '🍜', name: 'Tonkotsu Ramen',       cat: 'Japon Mutfağı', hot: true,  group: 'bowl',    bubble: 'İtadakimasu~! Sıcak ramen gibisi yok! 🍜' },
  { id: 'sushi',           idx: 1,  emoji: '🍣', name: 'Somon Nigiri & Maki',  cat: 'Japon Mutfağı', hot: false, group: 'bowl',    bubble: 'Taze somon nigiri ağızda dağılıyor~! 🍣' },
  { id: 'onigiri',         idx: 2,  emoji: '🍙', name: 'Üçgen Onigiri',        cat: 'Japon Mutfağı', hot: false, group: 'twohand', bubble: 'Çıtır yosunlu onigiri çok lezzetli! 🍙' },
  { id: 'dango',           idx: 3,  emoji: '🍡', name: 'Üç Renkli Hanami Dango',cat:'Japon Tatlısı', hot: false, group: 'skewer',  bubble: 'Yumuşacık pembe-beyaz-yeşil dango~! 🍡' },
  { id: 'taiyaki',         idx: 4,  emoji: '🥞', name: 'Çikolatalı Taiyaki',   cat: 'Japon Tatlısı', hot: true,  group: 'skewer',  bubble: 'Önce kafasından mı kuyruğundan mı yesem? 😋' },
  { id: 'takoyaki',        idx: 5,  emoji: '🐙', name: 'Osaka Takoyaki',       cat: 'Japon Mutfağı', hot: true,  group: 'bowl',    bubble: 'Hafuhafu! İçi sıcacık ve sosluymuş! 🔥' },
  { id: 'bento',           idx: 6,  emoji: '🍱', name: 'Özel Okul Bentosu',    cat: 'Japon Mutfağı', hot: false, group: 'bowl',    bubble: 'Sosis ahtapotlu bento kutusuna bayıldım! 🍱' },
  { id: 'curry',           idx: 7,  emoji: '🍛', name: 'Çıtır Katsu Köri',     cat: 'Japon Mutfağı', hot: true,  group: 'fork',    bubble: 'Sıcak baharatlı katsu köri enerji verdi! 🍛' },
  { id: 'strawberry_cake', idx: 8,  emoji: '🍰', name: 'Çilekli Shortcake',    cat: 'Tatlı & Pasta', hot: false, group: 'fork',    bubble: 'Kremalı çilekli pasta... Cennet gibi~! 🍰' },
  { id: 'donut',           idx: 9,  emoji: '🍩', name: 'Pembe Soslu Donut',    cat: 'Tatlı & Pasta', hot: false, group: 'skewer',  bubble: 'Renkli şekerlemeli donut süper tatlı! 🍩' },
  { id: 'ice_cream',       idx: 10, emoji: '🍦', name: 'Üç Top Dondurma',      cat: 'Soğuk İkram',   hot: false, group: 'cone',    bubble: 'Erimeden hızlıca yalamalıyım~! 🍦' },
  { id: 'parfait',         idx: 11, emoji: '🍨', name: 'Çilekli Kupa Parfe',   cat: 'Tatlı & Pasta', hot: false, group: 'fork',    bubble: 'Kat kat krema ve çilekli parfe! ✨' },
  { id: 'macaron',         idx: 12, emoji: '🧁', name: 'Fransız Makaron Seti', cat: 'Tatlı & Pasta', hot: false, group: 'skewer',  bubble: 'Çıtır kabuklu pastel makaronlar çok zarif! 💕' },
  { id: 'chocolate',       idx: 13, emoji: '🍫', name: 'Altın Yaldızlı Çikolata',cat:'Tatlı & Pasta',hot: false, group: 'skewer',  bubble: 'Bir parçasını da sana ayırdım, aaa de~! 🍫' },
  { id: 'pudding',         idx: 14, emoji: '🍮', name: 'Karamelli Purin Puding',cat:'Japon Tatlısı', hot: false, group: 'fork',    bubble: 'Bıngıl bıngıl sallanan karamelli puding! 🍮' },
  { id: 'pizza',           idx: 15, emoji: '🍕', name: 'Uzayan Peynirli Pizza',cat: 'Sokak Lezzeti', hot: true,  group: 'twohand', bubble: 'Erimiş kaşarı uzadıkça uzuyor~! 🍕' },
  { id: 'burger',          idx: 16, emoji: '🍔', name: 'Çift Katlı Cheeseburger',cat:'Sokak Lezzeti',hot: true,  group: 'twohand', bubble: 'Kocaman burgeri ısırmak için ağzımı açtım! 🍔' },
  { id: 'doner',           idx: 17, emoji: '🥙', name: 'Soslu Hatay Dürüm',    cat: 'Türk Mutfağı',  hot: true,  group: 'twohand', bubble: 'Bol soslu kızarmış dürüm döner efsane! 🥙' },
  { id: 'lahmacun',        idx: 18, emoji: '🫓', name: 'Çıtır Limonlu Lahmacun',cat:'Türk Mutfağı',  hot: true,  group: 'twohand', bubble: 'Bol limonlu çıtır lahmacun gibisi yok! 🍋' },
  { id: 'baklava',         idx: 19, emoji: '🍯', name: 'Antep Fıstıklı Baklava',cat:'Türk Tatlısı',  hot: false, group: 'fork',    bubble: 'Şerbeti ve Antep fıstığı şahane çıtırdıyor! 🍯' },
  { id: 'boba_tea',        idx: 20, emoji: '🧋', name: 'Tapiokalı Bubble Tea', cat: 'İçecekler',     hot: false, group: 'drink',   bubble: 'Pipetten gelen tapioka incileri çok eğlenceli! 🧋' },
  { id: 'strawberry_milk', idx: 21, emoji: '🥛', name: 'Pembe Çilekli Süt',    cat: 'İçecekler',     hot: false, group: 'drink',   bubble: 'Soğuk çilekli süt içince keyfim yerine geldi! 🍓' },
  { id: 'matcha_latte',    idx: 22, emoji: '🍵', name: 'Köpüklü Matcha Latte', cat: 'İçecekler',     hot: true,  group: 'drink',   bubble: 'Üf üf... Sıcak matcha latte içimi ısıttı~ 🍵' },
  { id: 'watermelon',      idx: 23, emoji: '🍉', name: 'Buz Gibi Karpuz Dilimi',cat:'Soğuk İkram',   hot: false, group: 'cone',    bubble: 'Kütür kütür sulu yaz karpuzu! 🍉' },
];

// ── 2. 42 Distinct Eating Animations Catalog ────────────────────────────────
// Each animation specifies posture ('stand' | 'sit' | 'seiza' | 'hop'),
// handMode ('twohand' | 'right_mouth' | 'bowl_chop' | 'fork_plate' | 'cone_lick' | 'straw_sip' | 'offer_first'),
// tempo, head/body flair, expression curve & Turkish label!
export const EATING_ANIMATIONS = [
  // Group A: Two-Handed Big Bites (#01 - #06)
  { id: 'twohand_eager_chomp',   idx: 0,  group: 'twohand', posture: 'stand', mode: 'twohand',     tempo: 6.8, sway: 0.12, flair: 'none',       label: '01 • İştahlı Çift El Isırık' },
  { id: 'twohand_shy_nibble',    idx: 1,  group: 'twohand', posture: 'stand', mode: 'twohand',     tempo: 4.5, sway: 0.06, flair: 'shy',        label: '02 • Utangaç Küçük Isırıklar' },
  { id: 'twohand_cheese_pull',   idx: 2,  group: 'twohand', posture: 'stand', mode: 'pull_stretch',tempo: 4.2, sway: 0.08, flair: 'pull',       label: '03 • Uzayan Peynir Çekişi' },
  { id: 'twohand_picnic_sit',    idx: 3,  group: 'twohand', posture: 'sit',   mode: 'twohand',     tempo: 5.6, sway: 0.14, flair: 'leg_kick',   label: '04 • Bağdaş Kurup Piknik Keyfi' },
  { id: 'twohand_starving_wolf', idx: 4,  group: 'twohand', posture: 'stand', mode: 'twohand',     tempo: 9.8, sway: 0.16, flair: 'hungry',     label: '05 • Kurt Gibi Hızlı Atıştırma' },
  { id: 'twohand_savory_nod',    idx: 5,  group: 'twohand', posture: 'stand', mode: 'twohand',     tempo: 5.0, sway: 0.05, flair: 'nod',        label: '06 • Gözleri Kapatıp Onaylama' },

  // Group B: Chopsticks & Bowl Slurp (#07 - #12)
  { id: 'bowl_blow_and_slurp',   idx: 6,  group: 'bowl',    posture: 'sit',   mode: 'bowl_chop',   tempo: 6.2, sway: 0.08, flair: 'blow_steam', label: '07 • Üfleyip Erişte Höpürdetme' },
  { id: 'chopstick_precise',     idx: 7,  group: 'bowl',    posture: 'stand', mode: 'bowl_chop',   tempo: 4.8, sway: 0.07, flair: 'cheek_hold', label: '08 • Zarif Çubuk & Yanak Tutma' },
  { id: 'hot_takoyaki_panic',    idx: 8,  group: 'bowl',    posture: 'stand', mode: 'bowl_chop',   tempo: 8.5, sway: 0.15, flair: 'hot_fan',    label: '09 • Ağzı Yanınca El Sallama' },
  { id: 'ramen_broth_sip',       idx: 9,  group: 'bowl',    posture: 'stand', mode: 'twohand_sip', tempo: 3.4, sway: 0.04, flair: 'ahhh',       label: '10 • Kaseyi Kaldırıp Çorba İçme' },
  { id: 'bento_happy_swing',     idx: 10, group: 'bowl',    posture: 'sit',   mode: 'bowl_chop',   tempo: 5.8, sway: 0.16, flair: 'leg_kick',   label: '11 • Ayak Sallayarak Bento Keyfi' },
  { id: 'gourmet_critic_taste',  idx: 11, group: 'bowl',    posture: 'stand', mode: 'bowl_chop',   tempo: 4.0, sway: 0.05, flair: 'enlightened',label: '12 • Gurme Tadım & Aydınlanma' },

  // Group C: Fork / Spoon Dessert Elegance (#13 - #18)
  { id: 'royal_teatime_fork',    idx: 12, group: 'fork',    posture: 'seiza', mode: 'fork_plate',  tempo: 4.4, sway: 0.05, flair: 'posh',       label: '13 • Asil Prenses Çatal Lokması' },
  { id: 'pudding_jiggle_poke',   idx: 13, group: 'fork',    posture: 'sit',   mode: 'fork_plate',  tempo: 5.4, sway: 0.12, flair: 'poke_first', label: '14 • Pudingi Dürterek Eğlenme' },
  { id: 'sweet_bliss_melt',      idx: 14, group: 'fork',    posture: 'stand', mode: 'fork_plate',  tempo: 5.0, sway: 0.18, flair: 'cheek_hold', label: '15 • Tatlı Koması Yanak Tutuşu' },
  { id: 'parfait_tall_spoon',    idx: 15, group: 'fork',    posture: 'stand', mode: 'fork_plate',  tempo: 5.2, sway: 0.09, flair: 'deep_scoop', label: '16 • Uzun Kaşıkla Parfe Keyfi' },
  { id: 'sneaky_midnight_snack', idx: 16, group: 'fork',    posture: 'stand', mode: 'fork_plate',  tempo: 7.2, sway: 0.08, flair: 'look_around',label: '17 • Geceyarısı Gizli Kaçamak' },
  { id: 'heart_eyes_feast',      idx: 17, group: 'fork',    posture: 'hop',   mode: 'fork_plate',  tempo: 7.6, sway: 0.15, flair: 'hearts',     label: '18 • Kalp Saçarak Neşeli Ziyafet' },

  // Group D: Skewer & Handheld Sweets (#19 - #24)
  { id: 'skewer_side_pull',      idx: 18, group: 'skewer',  posture: 'stand', mode: 'skewer_side', tempo: 5.2, sway: 0.10, flair: 'pull',       label: '19 • Şişten Yana Çekerek Koparma' },
  { id: 'taiyaki_head_first',    idx: 19, group: 'skewer',  posture: 'stand', mode: 'right_mouth', tempo: 5.6, sway: 0.11, flair: 'inspect',    label: '20 • Önce Bakıp Kafadan Isırma' },
  { id: 'donut_finger_loop',     idx: 20, group: 'skewer',  posture: 'sit',   mode: 'right_mouth', tempo: 5.0, sway: 0.15, flair: 'hum',        label: '21 • Mırıldanarak Donut Keyfi' },
  { id: 'macaron_pinky_up',      idx: 21, group: 'skewer',  posture: 'seiza', mode: 'right_mouth', tempo: 4.0, sway: 0.06, flair: 'posh',       label: '22 • Fransız Kafe Zarafeti' },
  { id: 'choco_snap_share',      idx: 22, group: 'skewer',  posture: 'stand', mode: 'offer_first', tempo: 5.2, sway: 0.10, flair: 'offer',      label: '23 • Önce Sana Uzatıp Paylaşma' },
  { id: 'sugar_rush_happy_hop',  idx: 23, group: 'skewer',  posture: 'hop',   mode: 'right_mouth', tempo: 7.8, sway: 0.18, flair: 'hop',        label: '24 • Şeker Enerjisiyle Zıplama' },

  // Group E: Cone Lick & Cold Treats (#25 - #30)
  { id: 'cone_gentle_lick',      idx: 24, group: 'cone',    posture: 'stand', mode: 'cone_lick',   tempo: 6.0, sway: 0.09, flair: 'lick',       label: '25 • Dondurma Külahı Yalama' },
  { id: 'brain_freeze_shock',    idx: 25, group: 'cone',    posture: 'stand', mode: 'cone_lick',   tempo: 8.2, sway: 0.12, flair: 'brainfreeze',label: '26 • Soğuktan Beyin Donması Şoku' },
  { id: 'summer_breeze_cone',    idx: 26, group: 'cone',    posture: 'sit',   mode: 'cone_lick',   tempo: 4.8, sway: 0.14, flair: 'leg_kick',   label: '27 • Esintide Serin Dondurma' },
  { id: 'double_scoop_balance',  idx: 27, group: 'cone',    posture: 'stand', mode: 'cone_lick',   tempo: 5.4, sway: 0.16, flair: 'balance',    label: '28 • Düşürmeden Dengeleyip Yeme' },
  { id: 'watermelon_crunch',     idx: 28, group: 'cone',    posture: 'sit',   mode: 'twohand_pan', tempo: 8.6, sway: 0.10, flair: 'crunch',     label: '29 • Soldan Sağa Karpuz Kütürdetme' },
  { id: 'sweet_wink_treat',      idx: 29, group: 'cone',    posture: 'stand', mode: 'cone_lick',   tempo: 5.2, sway: 0.10, flair: 'wink',       label: '30 • Göz Kırparak Tatlı Keyfi' },

  // Group F: Straw Sip & Hot Mug (#31 - #36)
  { id: 'boba_chewy_sip',        idx: 30, group: 'drink',   posture: 'stand', mode: 'straw_sip',   tempo: 5.8, sway: 0.10, flair: 'boba_chew',  label: '31 • Pipetle Çekip Tapioka Çiğneme' },
  { id: 'hot_mug_warm_hands',    idx: 31, group: 'drink',   posture: 'seiza', mode: 'twohand_sip', tempo: 3.6, sway: 0.06, flair: 'blow_steam', label: '32 • İki Elle Kupa Isıtıp Yudumlama' },
  { id: 'kawaii_milk_box_sip',   idx: 32, group: 'drink',   posture: 'sit',   mode: 'straw_sip',   tempo: 4.6, sway: 0.13, flair: 'leg_kick',   label: '33 • Pipetli Süt Kutusu Keyfi' },
  { id: 'cafe_window_gaze',      idx: 33, group: 'drink',   posture: 'sit',   mode: 'twohand_sip', tempo: 3.8, sway: 0.07, flair: 'look_around',label: '34 • Etrafı İzleyerek Huzurlu Yudum' },
  { id: 'slurp_last_drop',       idx: 34, group: 'drink',   posture: 'stand', mode: 'straw_sip',   tempo: 7.4, sway: 0.12, flair: 'shake_cup',  label: '35 • Son Damlasına Kadar Çekme' },
  { id: 'energized_cheers',      idx: 35, group: 'drink',   posture: 'stand', mode: 'cheers_sip',  tempo: 4.8, sway: 0.10, flair: 'cheers',     label: '36 • Önce Şerefe Kaldırıp İçme' },

  // Group G: Special / Playful Anime Feasts (#37 - #42)
  { id: 'offer_to_user_aa',      idx: 36, group: 'any',     posture: 'stand', mode: 'offer_first', tempo: 5.4, sway: 0.11, flair: 'offer',      label: '37 • Ekrana "Aaa~" Diyerek Uzatma' },
  { id: 'tummy_pat_satisfied',   idx: 37, group: 'any',     posture: 'stand', mode: 'right_mouth', tempo: 5.6, sway: 0.09, flair: 'tummy_pat',  label: '38 • Yiyip Göbeğini Pışpışlama' },
  { id: 'idol_wink_bite',        idx: 38, group: 'any',     posture: 'stand', mode: 'idol_pose',   tempo: 5.8, sway: 0.12, flair: 'wink',       label: '39 • Zafer Pozuyla İdol Isırığı' },
  { id: 'sleepy_midnight_munch', idx: 39, group: 'any',     posture: 'sit',   mode: 'twohand',     tempo: 3.2, sway: 0.08, flair: 'sleepy',     label: '40 • Uykulu Gözlerle Gece Atıştırması' },
  { id: 'spinning_delight_feast',idx: 40, group: 'any',     posture: 'hop',   mode: 'twohand',     tempo: 6.4, sway: 0.16, flair: 'twirl',      label: '41 • Lezzetten Dönerek Dans Etme' },
  { id: 'neko_playful_pounce',   idx: 41, group: 'any',     posture: 'seiza', mode: 'sniff_munch', tempo: 7.8, sway: 0.15, flair: 'sniff',      label: '42 • Önce Koklayıp Kedi Gibi Yeme' },
];

// ── 3. Procedural 3D Gourmet Food Mesh Builder (24 Distinct Models!) ────────
export function buildFoodMesh(THREE, foodId) {
  const g = new THREE.Group();
  const mat = (hex, rough = 0.42) => new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 0.24,
    roughness: rough,
    metalness: 0.06,
  });

  switch (foodId) {
    case 'ramen': {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.065, 0.085, 20), mat(0xb91c1c, 0.35));
      const broth = new THREE.Mesh(new THREE.CircleGeometry(0.098, 20), mat(0xf59e0b, 0.25));
      broth.rotation.x = -Math.PI / 2; broth.position.y = 0.036;
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 8), mat(0xfef9c3));
      egg.scale.set(1, 0.55, 1.25); egg.position.set(0.032, 0.042, 0.015);
      const naruto = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 14), mat(0xfda4af));
      naruto.position.set(-0.03, 0.042, -0.015);
      const stick1 = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0025, 0.19, 6), mat(0x78350f));
      stick1.rotation.z = 1.32; stick1.position.set(0.02, 0.062, 0);
      g.add(bowl, broth, egg, naruto, stick1);
      break;
    }
    case 'sushi': {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.11), mat(0xd97706, 0.6));
      for (const sx of [-0.042, 0.042]) {
        const rice = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.026, 0.032), mat(0xf8fafc));
        rice.position.set(sx, 0.022, 0);
        const fish = new THREE.Mesh(new THREE.BoxGeometry(0.060, 0.012, 0.036), mat(sx < 0 ? 0xfb7185 : 0xef4444, 0.35));
        fish.position.set(sx, 0.038, 0);
        g.add(rice, fish);
      }
      g.add(tray);
      break;
    }
    case 'onigiri': {
      const rice = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.105, 3), mat(0xf8fafc, 0.8));
      rice.scale.set(1, 1, 0.55);
      const nori = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.048, 0.068), mat(0x14532d, 0.85));
      nori.position.y = -0.026;
      g.add(rice, nori);
      break;
    }
    case 'dango': {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 8), mat(0xd97706));
      const cols = [0x86efac, 0xffffff, 0xfda4af];
      cols.forEach((c, i) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), mat(c, 0.45));
        b.position.y = -0.02 + i * 0.052;
        g.add(b);
      });
      g.add(stick);
      break;
    }
    case 'taiyaki': {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 10), mat(0xd97706, 0.7));
      body.scale.set(1.25, 0.78, 0.42);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.055, 4), mat(0xb45309, 0.7));
      tail.rotation.z = Math.PI / 2; tail.position.x = -0.085;
      g.add(body, tail);
      break;
    }
    case 'takoyaki': {
      const boat = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.022, 0.095), mat(0xfde68a, 0.7));
      for (const x of [-0.048, 0, 0.048]) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), mat(0xb45309, 0.4));
        b.position.set(x, 0.026, 0);
        g.add(b);
      }
      g.add(boat);
      break;
    }
    case 'bento': {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.036, 0.13), mat(0x991b1b, 0.4));
      const rice = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.105), mat(0xf8fafc));
      rice.position.set(-0.04, 0.018, 0);
      const umeboshi = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), mat(0xdc2626));
      umeboshi.position.set(-0.04, 0.028, 0);
      const egg = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.022, 0.045), mat(0xfacc15));
      egg.position.set(0.04, 0.018, -0.025);
      const octo = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), mat(0xef4444));
      octo.position.set(0.04, 0.022, 0.03);
      g.add(box, rice, umeboshi, egg, octo);
      break;
    }
    case 'curry': {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.016, 20), mat(0xf8fafc, 0.3));
      const sauce = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.014, 16), mat(0x92400e, 0.35));
      sauce.position.set(0.015, 0.012, 0);
      const rice = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), mat(0xffffff));
      rice.scale.set(1, 0.55, 1.2); rice.position.set(-0.035, 0.018, 0);
      g.add(plate, sauce, rice);
      break;
    }
    case 'strawberry_cake': {
      const sponge = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.065, 3), mat(0xfef08a, 0.7));
      const cream = new THREE.Mesh(new THREE.CylinderGeometry(0.077, 0.077, 0.022, 3), mat(0xffffff, 0.5));
      cream.position.y = 0.026;
      const berry = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.038, 10), mat(0xe11d48, 0.4));
      berry.position.y = 0.052;
      g.add(sponge, cream, berry);
      break;
    }
    case 'donut': {
      const dough = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.024, 12, 22), mat(0xd97706, 0.65));
      const icing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.022, 10, 22), mat(0xf472b6, 0.3));
      icing.position.z = 0.005;
      g.add(dough, icing);
      break;
    }
    case 'ice_cream': {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.12, 14), mat(0xd97706, 0.75));
      cone.rotation.x = Math.PI; cone.position.y = -0.04;
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), mat(0xfef9c3));
      s1.position.y = 0.03;
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 12), mat(0xfb7185));
      s2.position.y = 0.082;
      const s3 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), mat(0x6ee7b7));
      s3.position.y = 0.126;
      g.add(cone, s1, s2, s3);
      break;
    }
    case 'parfait': {
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.032, 0.13, 16), mat(0xfbcfe8, 0.25));
      const cream = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.065, 14), mat(0xffffff, 0.4));
      cream.position.y = 0.088;
      const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), mat(0xdc2626, 0.2));
      cherry.position.set(0.015, 0.122, 0);
      g.add(glass, cream, cherry);
      break;
    }
    case 'macaron': {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.012, 16), mat(0xffffff, 0.3));
      const cols = [0xf472b6, 0xc084fc, 0x6ee7b7];
      cols.forEach((c, i) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 14), mat(c, 0.45));
        m.position.set((i - 1) * 0.025, 0.022 + (i === 1 ? 0.022 : 0), 0);
        g.add(m);
      });
      g.add(plate);
      break;
    }
    case 'chocolate': {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.125, 0.018), mat(0x451a03, 0.4));
      const foil = new THREE.Mesh(new THREE.BoxGeometry(0.090, 0.065, 0.022), mat(0xfacc15, 0.25));
      foil.position.y = -0.032;
      g.add(bar, foil);
      break;
    }
    case 'pudding': {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.012, 18), mat(0xffffff, 0.3));
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.058, 0.062, 18), mat(0xfde047, 0.3));
      body.position.y = 0.036;
      const caramel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.046, 0.014, 18), mat(0x78350f, 0.2));
      caramel.position.y = 0.068;
      body.name = 'jiggly';
      g.add(plate, body, caramel);
      break;
    }
    case 'pizza': {
      const slice = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.15, 3), mat(0xfacc15, 0.55));
      slice.scale.set(1, 1, 0.22);
      slice.rotation.x = Math.PI * 0.35;
      const pep = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 10), mat(0xb91c1c));
      pep.position.set(0, 0.01, 0.018);
      g.add(slice, pep);
      break;
    }
    case 'burger': {
      const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.024, 18), mat(0xd97706, 0.7));
      const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.070, 0.022, 18), mat(0x451a03, 0.8));
      patty.position.y = 0.022;
      const cheese = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.006, 0.11), mat(0xfacc15, 0.4));
      cheese.position.y = 0.035;
      const lettuce = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.010, 14), mat(0x22c55e));
      lettuce.position.y = 0.042;
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), mat(0xd97706, 0.65));
      top.position.y = 0.045;
      g.add(bot, patty, cheese, lettuce, top);
      break;
    }
    case 'doner': {
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, 0.17, 16), mat(0xfde68a, 0.75));
      const foil = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.036, 0.085, 16), mat(0xe2e8f0, 0.25));
      foil.position.y = -0.045;
      const filling = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), mat(0x991b1b, 0.6));
      filling.position.y = 0.085;
      g.add(wrap, foil, filling);
      break;
    }
    case 'lahmacun': {
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.19, 16), mat(0xd97706, 0.75));
      const greens = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), mat(0x16a34a));
      greens.position.y = 0.095;
      const lemon = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), mat(0xfef08a));
      lemon.position.set(0.025, 0.07, 0);
      g.add(roll, greens, lemon);
      break;
    }
    case 'baklava': {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.012, 16), mat(0xffffff, 0.3));
      for (const ox of [-0.028, 0.028]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.034, 0.044), mat(0xd97706, 0.35));
        b.rotation.y = Math.PI / 4; b.position.set(ox, 0.022, 0);
        const pist = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), mat(0x4ade80, 0.8));
        pist.scale.set(1, 0.4, 1); pist.position.set(ox, 0.041, 0);
        g.add(b, pist);
      }
      g.add(plate);
      break;
    }
    case 'boba_tea': {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.13, 18), mat(0xfde68a, 0.3));
      const pearls = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.035, 0.028, 16), mat(0x292524, 0.3));
      pearls.position.y = -0.048;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(0xf8fafc, 0.2));
      dome.position.y = 0.065;
      const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.17, 10), mat(0xf43f5e, 0.4));
      straw.position.set(0.01, 0.065, 0); straw.rotation.z = -0.12;
      g.add(cup, pearls, dome, straw);
      break;
    }
    case 'strawberry_milk': {
      const carton = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.105, 0.056), mat(0xfbcfe8, 0.5));
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.032, 0.058), mat(0xf43f5e, 0.5));
      const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.08, 8), mat(0xffffff));
      straw.position.set(0.015, 0.075, 0); straw.rotation.z = -0.2;
      g.add(carton, stripe, straw);
      break;
    }
    case 'matcha_latte': {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.095, 18), mat(0xf8fafc, 0.35));
      const matcha = new THREE.Mesh(new THREE.CircleGeometry(0.044, 16), mat(0x4ade80, 0.4));
      matcha.rotation.x = -Math.PI / 2; matcha.position.y = 0.046;
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 14), mat(0xf8fafc, 0.35));
      handle.position.set(0.052, 0, 0);
      g.add(mug, matcha, handle);
      break;
    }
    case 'watermelon':
    default: {
      const red = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.028, 18, 1, false, 0, Math.PI), mat(0xef4444, 0.5));
      red.rotation.x = Math.PI / 2;
      const rind = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.012, 8, 18, Math.PI), mat(0x16a34a, 0.6));
      g.add(red, rind);
      break;
    }
  }
  g.scale.setScalar(1.95);
  g.traverse((o) => {
    if (o.isMesh) {
      o.frustumCulled = false;
      o.renderOrder = 8;
    }
  });
  return g;
}

export function buildUtensilMorselMesh(THREE, food) {
  const g = new THREE.Group();
  const mat = (hex, rough = 0.35, metal = 0.1) => new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 0.22,
    roughness: rough,
    metalness: metal,
  });

  if (food.group === 'bowl') {
    // Pair of wooden chopsticks + lifted food morsel!
    for (const off of [-0.008, 0.008]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0022, 0.18, 6), mat(0x92400e, 0.55));
      st.rotation.z = Math.PI * 0.46;
      st.position.set(0.06, off * 0.6, off);
      g.add(st);
    }
    if (food.id === 'ramen') {
      // Lifted golden noodle strands!
      for (let i = -2; i <= 2; i++) {
        const nd = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.065, 6), mat(0xfef08a, 0.35));
        nd.position.set(-0.015, -0.028, i * 0.006);
        g.add(nd);
      }
    } else if (food.id === 'sushi') {
      const rice = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.022, 0.026), mat(0xf8fafc));
      const fish = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.010, 0.030), mat(0xfb7185));
      fish.position.y = 0.015;
      rice.position.x = -0.015; fish.position.x = -0.015;
      g.add(rice, fish);
    } else {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), mat(food.id === 'takoyaki' ? 0xd97706 : 0xfb7185));
      ball.position.set(-0.015, -0.005, 0);
      g.add(ball);
    }
  } else {
    // Gleaming silver fork/spoon + sweet dessert/curry bite!
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.006, 0.012), mat(0xe2e8f0, 0.2, 0.75));
    handle.position.set(0.055, 0, 0);
    const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 8), mat(0xe2e8f0, 0.2, 0.75));
    scoop.scale.set(1.3, 0.32, 0.95);
    scoop.position.set(-0.018, -0.004, 0);
    const biteCol = food.id === 'curry' ? 0xb45309 : (food.id === 'baklava' ? 0x84cc16 : (food.id === 'pudding' ? 0xfacc15 : 0xfda4af));
    const bite = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 10), mat(biteCol, 0.35));
    bite.position.set(-0.018, 0.012, 0);
    g.add(handle, scoop, bite);
  }
  g.scale.setScalar(1.65);
  g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 9; } });
  return g;
}

// ── 4. Procedural Munch / Sip / Sparkle Sound Synthesizer ───────────────────
class GourmetAudio {
  constructor() { this.ctx = null; }
  ensure() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      try { const AC = window.AudioContext || window.webkitAudioContext; this.ctx = new AC(); } catch (_) {}
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  playBite(isDrink = false) {
    const c = this.ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = isDrink ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(isDrink ? 340 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(isDrink ? 560 : 120, now + 0.08);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(c.destination);
    osc.start(now); osc.stop(now + 0.10);
  }
}

// ── 5. Main Eating Engine Factory ───────────────────────────────────────────
export function createEatingEngine({ THREE, scene, rootPivot, setVrmBoneLerp, spawnBurstParticles }) {
  const audio = new GourmetAudio();
  const _e0 = new THREE.Vector3();
  const _T = new THREE.Vector3();
  const _uDir = new THREE.Vector3();
  const _P = new THREE.Vector3();
  const _pPerp = new THREE.Vector3();
  const _elbow = new THREE.Vector3();
  const _dir1 = new THREE.Vector3();
  const _dir2 = new THREE.Vector3();
  const _localDir2 = new THREE.Vector3();
  const _qUpper = new THREE.Quaternion();
  const _qUpperInv = new THREE.Quaternion();
  const _qLower = new THREE.Quaternion();

  const foodAnchor = new THREE.Group();
  foodAnchor.visible = false;
  scene.add(foodAnchor);

  const morselAnchor = new THREE.Group();
  morselAnchor.visible = false;
  scene.add(morselAnchor);

  // Steam & Crumb 3D Particles
  const steamParticles = [];
  const steamGeo = new THREE.SphereGeometry(0.026, 8, 8);
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(steamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false }));
    m.renderOrder = 11;
    m.visible = false;
    scene.add(m);
    steamParticles.push({ m, vx: 0, vy: 0, life: 0, maxLife: 0.75, isCrumb: false });
  }

  let currentFoodMesh = null;
  let currentMorselMesh = null;
  let currentFoodId = '';
  let currentAnimIdx = 0;
  let eatElapsed = 0;
  let biteSoundTimer = 0;
  let steamTimer = 0;
  let blend = 0;

  // Exact Analytical 2-Bone Arm IK in VRM Normalized Space (+X=Left, -X=Right, +Y=Up, +Z=Forward)
  // Guarantees elbows stay naturally DOWN at sides and hands NEVER cross across the stomach!
  function solveArmIK(vrm, isLeft, tx, ty, tz, poleX, poleY, poleZ, alpha) {
    const ndUA = vrm.humanoid.getNormalizedBoneNode(isLeft ? 'leftUpperArm' : 'rightUpperArm');
    const ndLA = vrm.humanoid.getNormalizedBoneNode(isLeft ? 'leftLowerArm' : 'rightLowerArm');
    if (!ndUA || !ndLA) return;

    const s = isLeft ? 1 : -1;
    const L1 = 0.23, L2 = 0.22;
    _e0.set(s, 0, 0);
    _T.set(tx, ty, tz);
    const d = clamp(_T.length(), 0.07, L1 + L2 - 0.006);
    _uDir.copy(_T).normalize();
    _P.set(poleX, poleY, poleZ).normalize();
    _pPerp.copy(_P).addScaledVector(_uDir, -_P.dot(_uDir));
    if (_pPerp.lengthSq() < 1e-5) _pPerp.set(s * 0.4, -1, 0.2);
    _pPerp.normalize();

    const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    _elbow.copy(_uDir).multiplyScalar(cosA * L1).addScaledVector(_pPerp, sinA * L1);
    _dir1.copy(_elbow).normalize();
    _dir2.copy(_uDir).multiplyScalar(d).sub(_elbow).normalize();

    _qUpper.setFromUnitVectors(_e0, _dir1);
    _qUpperInv.copy(_qUpper).invert();
    _localDir2.copy(_dir2).applyQuaternion(_qUpperInv);
    _qLower.setFromUnitVectors(_e0, _localDir2);

    if (vrm.meta?.metaVersion === '0') {
      _qUpper.x = -_qUpper.x; _qUpper.z = -_qUpper.z;
      _qLower.x = -_qLower.x; _qLower.z = -_qLower.z;
    }
    ndUA.quaternion.slerp(_qUpper, alpha);
    ndLA.quaternion.slerp(_qLower, alpha);
  }

  function spawnSteamOrCrumb(wx, wy, wz, isCrumb, colHex = 0xfef3c7) {
    const p = steamParticles.find((q) => q.life <= 0);
    if (!p) return;
    p.isCrumb = isCrumb;
    p.life = isCrumb ? 0.45 : 0.75;
    p.maxLife = p.life;
    p.m.position.set(wx + (Math.random() - 0.5) * 0.06, wy, wz + (Math.random() - 0.5) * 0.04);
    p.vx = (Math.random() - 0.5) * (isCrumb ? 0.5 : 0.12);
    p.vy = isCrumb ? (0.35 + Math.random() * 0.4) : (0.28 + Math.random() * 0.2);
    p.m.material.color.setHex(isCrumb ? colHex : 0xffffff);
    p.m.visible = true;
  }

  function ensureFoodLoaded(foodIdx, animIdx) {
    const food = FOOD_CATALOG[((foodIdx % FOOD_CATALOG.length) + FOOD_CATALOG.length) % FOOD_CATALOG.length];
    if (food.id !== currentFoodId || !currentFoodMesh) {
      while (foodAnchor.children.length > 0) foodAnchor.remove(foodAnchor.children[0]);
      while (morselAnchor.children.length > 0) morselAnchor.remove(morselAnchor.children[0]);
      currentFoodMesh = buildFoodMesh(THREE, food.id);
      foodAnchor.add(currentFoodMesh);
      if (food.group === 'bowl' || food.group === 'fork') {
        currentMorselMesh = buildUtensilMorselMesh(THREE, food);
        morselAnchor.add(currentMorselMesh);
      } else {
        currentMorselMesh = null;
      }
      currentFoodId = food.id;
      eatElapsed = 0;
    }
    if (typeof animIdx === 'number' && animIdx >= 0) {
      currentAnimIdx = animIdx % EATING_ANIMATIONS.length;
    } else {
      const matching = EATING_ANIMATIONS.filter((a) => a.group === food.group || a.group === 'any');
      currentAnimIdx = matching[Math.floor(Math.random() * matching.length)]?.idx ?? 0;
    }
    return { food, anim: EATING_ANIMATIONS[currentAnimIdx] };
  }

  function updateParticles(dt) {
    for (const p of steamParticles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.isCrumb) p.vy -= 2.4 * dt;
      p.m.position.x += p.vx * dt;
      p.m.position.y += p.vy * dt;
      const k = clamp(p.life / p.maxLife, 0, 1);
      p.m.scale.setScalar(p.isCrumb ? 0.45 * k : (0.5 + (1 - k) * 0.9));
      p.m.material.opacity = p.isCrumb ? k : k * 0.42;
      if (p.life <= 0) p.m.visible = false;
    }
  }

  function update(dt, t, isEating, foodIdx, animIdx, currentVrm, currentModel) {
    updateParticles(dt);
    blend = lerp(blend, isEating ? 1.0 : 0.0, Math.min(1, dt * 8.0));

    if (blend < 0.01) {
      if (foodAnchor.visible || morselAnchor.visible) {
        foodAnchor.visible = false;
        morselAnchor.visible = false;
        currentFoodId = '';
        if (currentVrm?.expressionManager) {
          try {
            currentVrm.expressionManager.setValue('aa', 0);
            currentVrm.expressionManager.setValue('oh', 0);
            currentVrm.expressionManager.setValue('blinkLeft', 0);
          } catch (_) {}
        }
      }
      return false;
    }

    const { food } = ensureFoodLoaded(foodIdx, eatElapsed === 0 ? animIdx : currentAnimIdx);
    const anim = EATING_ANIMATIONS[currentAnimIdx] || EATING_ANIMATIONS[0];
    eatElapsed += dt;
    foodAnchor.visible = true;

    // Gentle progressive bite shrinking (1.0 -> 0.78 so food stays clearly visible!)
    const biteShrink = lerp(1.0, 0.78, clamp(eatElapsed / 7.5, 0, 1));
    foodAnchor.scale.setScalar(biteShrink * blend);

    // Jiggly pudding physics!
    if (food.id === 'pudding' && currentFoodMesh) {
      const jig = currentFoodMesh.getObjectByName('jiggly');
      if (jig) jig.rotation.z = Math.sin(t * 22) * 0.09;
    }

    // Non-VRM 3D Animal Eating (cat / fox / owl)
    if (!currentVrm && currentModel) {
      foodAnchor.position.set(0, 0.10, 0.42);
      foodAnchor.rotation.set(0, t * 0.6, 0);
      currentModel.rotation.x = Math.sin(t * 7.5) * 0.16;
      return true;
    }

    if (!currentVrm?.humanoid) return false;

    const cycle = Math.sin(t * anim.tempo);
    const lift = clamp((cycle + 0.35) / 1.35, 0, 1); // 0 = away, 1 = at mouth!
    const chew = Math.abs(Math.sin(t * (anim.tempo * 2.1)));
    const sway = Math.sin(t * 2.8) * anim.sway;

    // 1. Lower Body Posture ('stand' | 'sit' | 'seiza' | 'hop')
    const hips = currentVrm.humanoid.getNormalizedBoneNode('hips');
    const restH = currentVrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;

    if (anim.posture === 'sit') {
      if (hips) hips.position.y = lerp(hips.position.y, restH * 0.48, blend);
      const kick = anim.flair === 'leg_kick' ? Math.sin(t * 6.5) * 0.22 : 0;
      setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -1.38,  0.10,  0.12, blend);
      setVrmBoneLerp(currentVrm, 'rightUpperLeg', -1.38, -0.10, -0.12, blend);
      setVrmBoneLerp(currentVrm, 'leftLowerLeg',   1.42 + kick, 0, 0, blend);
      setVrmBoneLerp(currentVrm, 'rightLowerLeg',  1.42 - kick, 0, 0, blend);
      setVrmBoneLerp(currentVrm, 'leftFoot',       0.20, 0, 0, blend);
      setVrmBoneLerp(currentVrm, 'rightFoot',      0.20, 0, 0, blend);
    } else if (anim.posture === 'seiza') {
      if (hips) hips.position.y = lerp(hips.position.y, restH * 0.44, blend);
      setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -1.32,  0.08,  0.08, blend);
      setVrmBoneLerp(currentVrm, 'rightUpperLeg', -1.32, -0.08, -0.08, blend);
      setVrmBoneLerp(currentVrm, 'leftLowerLeg',   2.18, 0, 0, blend);
      setVrmBoneLerp(currentVrm, 'rightLowerLeg',  2.18, 0, 0, blend);
    } else if (anim.posture === 'hop') {
      const hopY = Math.abs(Math.sin(t * 5.8)) * 0.08;
      if (hips) hips.position.y = lerp(hips.position.y, restH + hopY, blend);
      if (anim.flair === 'twirl') rootPivot.rotation.y += dt * 2.6;
      setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.12, 0,  0.06, blend);
      setVrmBoneLerp(currentVrm, 'rightUpperLeg',  0.12, 0, -0.06, blend);
      setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.24, 0, 0, blend);
      setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.24, 0, 0, blend);
    } else {
      const bob = Math.sin(t * 4.5) * 0.018;
      if (hips) hips.position.y = lerp(hips.position.y, restH * 0.96 + bob, blend);
      setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.06, 0,  0.05, blend);
      setVrmBoneLerp(currentVrm, 'rightUpperLeg',  0.06, 0, -0.05, blend);
      setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.12, 0, 0, blend);
      setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.12, 0, 0, blend);
    }

    // 2. Torso & Head Flair Choreography
    let headPitch = 0.06 + lift * 0.14;
    let headYaw = sway * 0.6;
    let headRoll = sway;
    if (anim.flair === 'nod') headPitch = 0.08 + Math.sin(t * 8.0) * 0.16;
    else if (anim.flair === 'look_around') headYaw = Math.sin(t * 3.2) * 0.42;
    else if (anim.flair === 'sniff' && eatElapsed < 1.0) headPitch = 0.28 + Math.sin(t * 14) * 0.06;
    else if (anim.flair === 'brainfreeze' && eatElapsed > 1.8) { headPitch = -0.18; headRoll = Math.sin(t * 16) * 0.14; }
    else if (anim.mode === 'twohand_pan') headYaw = Math.sin(t * 5.5) * 0.24;

    setVrmBoneLerp(currentVrm, 'spine', 0.08 + lift * 0.05, 0, sway * 0.45, blend);
    setVrmBoneLerp(currentVrm, 'chest', 0.05, 0, sway * 0.35, blend);
    setVrmBoneLerp(currentVrm, 'head', headPitch, headYaw, headRoll, blend);

    // 3. Exact 2-Bone IK Hand-to-Mouth Choreography (Elbows Down, Zero Arm Crossing!)
    // Offsets (tx, ty, tz) are from each shoulder (+0.13 left / -0.13 right) in VRM space:
    //   Mouth height ~ ty = +0.08, Chest height ~ ty = -0.13, Forward ~ tz = +0.22..0.28
    const isOfferPhase = (anim.mode === 'offer_first' || anim.mode === 'cheers_sip') && eatElapsed < 1.3;
    const useUtensil = (anim.mode === 'bowl_chop' || anim.mode === 'fork_plate') && !!currentMorselMesh;
    morselAnchor.visible = useUtensil;

    if (isOfferPhase) {
      // Extend right hand forward offering the treat/drink to the user ("Aaa~!" / "Şerefe!")
      morselAnchor.visible = false;
      solveArmIK(currentVrm, false, 0.08, 0.02, 0.34, -0.35, -1.0, 0.20, blend);
      solveArmIK(currentVrm, true, -0.03, -0.22, 0.14, 0.45, -1.0, 0.10, blend);
    } else if (anim.flair === 'brainfreeze' && eatElapsed > 2.0) {
      // Cute Brain-Freeze! Left hand holds temple (+0.04, +0.16, +0.10), right hand lowers cone!
      solveArmIK(currentVrm, true, -0.05, 0.16, 0.11, 0.45, -1.0, 0.25, blend);
      solveArmIK(currentVrm, false, 0.06, -0.14, 0.24, -0.40, -1.0, 0.18, blend);
    } else if (anim.mode === 'twohand' || anim.mode === 'twohand_pan' || anim.mode === 'twohand_sip' || anim.mode === 'pull_stretch') {
      const panX = anim.mode === 'twohand_pan' ? Math.sin(t * 5.5) * 0.04 : 0;
      const pullZ = anim.mode === 'pull_stretch' ? (1 - lift) * 0.08 : 0;
      const handY = lerp(-0.11, 0.07, lift);
      const handZ = lerp(0.25 + pullZ, 0.20, lift);
      solveArmIK(currentVrm, true,  -0.075 + panX, handY, handZ,  0.38, -1.0, 0.22, blend);
      solveArmIK(currentVrm, false,  0.075 + panX, handY, handZ, -0.38, -1.0, 0.22, blend);
    } else if (anim.mode === 'bowl_chop' || anim.mode === 'fork_plate') {
      // Left hand holds bowl/plate steadily at chest; right hand brings chopsticks/fork to mouth!
      solveArmIK(currentVrm, true, -0.06, -0.14, 0.25, 0.42, -1.0, 0.15, blend);
      if (anim.flair === 'hot_fan' && lift < 0.42) {
        const fan = Math.sin(t * 24) * 0.04;
        solveArmIK(currentVrm, false, 0.06 + fan, 0.08, 0.20, -0.42, -1.0, 0.22, blend);
      } else {
        solveArmIK(currentVrm, false, lerp(0.05, 0.09, lift), lerp(-0.11, 0.08, lift), lerp(0.25, 0.20, lift), -0.38, -1.0, 0.22, blend);
      }
    } else if (anim.mode === 'idol_pose') {
      // Left hand peace/idol pose beside cheek, right hand feeds mouth!
      solveArmIK(currentVrm, true, 0.02, 0.12, 0.16, 0.48, -1.0, 0.25, blend);
      solveArmIK(currentVrm, false, 0.085, lerp(-0.11, 0.075, lift), lerp(0.25, 0.20, lift), -0.38, -1.0, 0.22, blend);
    } else {
      // Single right-hand treat / cone lick / straw sip / skewer / tummy pat / cheek hold
      if (anim.flair === 'tummy_pat' && eatElapsed > 1.8) {
        const pat = Math.sin(t * 9) * 0.03;
        solveArmIK(currentVrm, true, -0.08 + pat, -0.22, 0.17, 0.42, -1.0, 0.12, blend);
      } else if (anim.flair === 'cheek_hold') {
        solveArmIK(currentVrm, true, -0.06, 0.08, 0.14, 0.40, -1.0, 0.22, blend);
      } else {
        solveArmIK(currentVrm, true, -0.02, -0.24, 0.12, 0.45, -1.0, 0.08, blend);
      }
      solveArmIK(currentVrm, false, 0.085, lerp(-0.11, 0.075, lift), lerp(0.25, 0.20, lift), -0.38, -1.0, 0.22, blend);
    }

    // Flush normalized bone rotations to raw skeleton BEFORE reading world positions!
    try { currentVrm.humanoid.update(); } catch (_) {}
    currentVrm.scene.updateMatrixWorld(true);

    // 4. Position 3D Food & Animated Utensil Morsel Clearly Outside Sleeves!
    const headNode = currentVrm.humanoid.getRawBoneNode('head') || currentVrm.humanoid.getNormalizedBoneNode('head');
    const headPos = new THREE.Vector3(0, 1.25, 0);
    if (headNode) headNode.getWorldPosition(headPos);

    const mouthPos = new THREE.Vector3(
      headPos.x + (anim.mode === 'twohand_pan' ? Math.sin(t * 5.5) * 0.05 : 0),
      headPos.y - 0.045,
      headPos.z + 0.22
    );
    const chestDishPos = new THREE.Vector3(headPos.x + 0.05, headPos.y - 0.24, headPos.z + 0.28);

    if (useUtensil) {
      // Bowl / Plate stays clearly visible at chest height while Fork / Chopsticks carry bite to mouth!
      foodAnchor.position.copy(chestDishPos);
      foodAnchor.rotation.set(0.22, rootPivot.rotation.y + sway * 0.4, 0);
      morselAnchor.position.lerpVectors(
        new THREE.Vector3(chestDishPos.x - 0.02, chestDishPos.y + 0.05, chestDishPos.z + 0.01),
        mouthPos,
        lift
      );
      morselAnchor.rotation.set(0.10, rootPivot.rotation.y - 0.25, lerp(-0.25, 0.08, lift));
      morselAnchor.scale.setScalar(blend);
    } else if (isOfferPhase) {
      foodAnchor.position.set(headPos.x - 0.03, headPos.y - 0.12, headPos.z + 0.36);
      foodAnchor.rotation.set(0.22, rootPivot.rotation.y + Math.sin(t * 4) * 0.15, 0);
    } else {
      const lowPos = new THREE.Vector3(headPos.x, headPos.y - 0.21, headPos.z + 0.27);
      foodAnchor.position.lerpVectors(lowPos, mouthPos, lift);
      foodAnchor.rotation.set(0.16, rootPivot.rotation.y + sway, 0);
    }

    // 5. Steam Wisps, Crumbs, Mouth Chewing ('aa'/'oh') & Happy Blink/Wink!
    if (food.hot) {
      steamTimer -= dt;
      if (steamTimer <= 0) {
        steamTimer = 0.22;
        spawnSteamOrCrumb(foodAnchor.position.x, foodAnchor.position.y + 0.06, foodAnchor.position.z, false);
      }
    }

    biteSoundTimer -= dt;
    if (lift > 0.82 && biteSoundTimer <= 0) {
      biteSoundTimer = 0.55;
      audio.playBite(food.group === 'drink');
      if (food.group !== 'drink') {
        spawnSteamOrCrumb(foodAnchor.position.x, foodAnchor.position.y + 0.02, foodAnchor.position.z + 0.04, true, 0xfde68a);
      }
      if (anim.flair === 'hearts' && Math.random() < 0.5) {
        spawnBurstParticles('♥', 2);
      }
    }

    const em = currentVrm.expressionManager;
    if (em) {
      try {
        const isDrink = food.group === 'drink';
        const isBlow = anim.flair === 'blow_steam' && lift < 0.45;
        em.setValue('aa', (!isDrink && !isBlow) ? (lift > 0.72 ? 0.68 : chew * 0.42) : 0);
        em.setValue('oh', (isDrink || isBlow) ? (0.45 + chew * 0.25) : 0);
        em.setValue('happy', anim.flair === 'brainfreeze' && eatElapsed > 1.8 ? 0.0 : 0.88);
        em.setValue('surprised', anim.flair === 'brainfreeze' && eatElapsed > 1.8 ? 0.85 : 0.0);
        if (anim.flair === 'wink') em.setValue('blinkLeft', 0.95);
        else if (anim.flair === 'sleepy') em.setValue('blink', 0.72);
      } catch (_) {}
    }

    return true;
  }

  return {
    update,
    FOOD_CATALOG,
    EATING_ANIMATIONS,
  };
}
