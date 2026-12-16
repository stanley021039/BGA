<script setup lang="ts">
import MediaFrameSurface from './MediaFrameSurface.vue';
import { effectVersionLabel, gachaItemDetails } from '../services/effect-variants';
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import type { GachaItem } from '../contracts/gacha';
import { cosmetic } from '../contracts/scene-cosmetics';
import { entranceVariant, isEntranceEffect } from '../services/entrance-effects';
import effects from '../../../public/shared/attack-effects.json';
import { motionAllowed, watchMotionCancellation } from '../services/motion-lifetime.js';
import AudioSettings from '../engines/audio-settings.js';
import AttackArtwork from './AttackArtwork.vue';
import EntrancePreview from './EntrancePreview.vue';
import FramePreview from './FramePreview.vue';
import GachaRewardThumbnail from './GachaRewardThumbnail.vue';
import SceneCosmeticPreview from './SceneCosmeticPreview.vue';
import LobbyBackgroundArt from './LobbyBackgroundArt.vue';
import UiBadge from './UiBadge.vue';
import UiButton from './UiButton.vue';
import UiField from './UiField.vue';
import UiHeading from './UiHeading.vue';
import UiIcon from './UiIcon.vue';

const props = defineProps<{
  item: GachaItem;
  name: string;
  image: string;
  area: boolean;
  attackId?: string;
  preview?: boolean;
  spectator?: boolean;
  elapsedMs?: number;
}>();
const emit = defineEmits<{ close: []; voice: [item: GachaItem]; silence: [] }>();
const moving = ref(false),
  showing = ref(false),
  replay = ref(0),
  stage = ref<HTMLElement | null>(null),
  back = ref<InstanceType<typeof UiButton> | null>(null);
const tones = { legendary: 'primary', epic: 'epic', rare: 'info', common: 'neutral' } as const;
const entrance = computed(() =>
  props.item.kind === 'entrances' && isEntranceEffect(props.item.id) ? props.item.id : undefined,
);
const attackChants: Partial<Record<string, readonly [string, string]>> = {
  explosion: ['將火光壓進最後一點。', '讓一瞬的焰，撼動整片大地。'],
  guanyin_barrage: ['一念定心，百掌隨形。', '此間萬物，臣服於我掌下。'],
  solar_phoenix: ['灰燼尚暖，火翼未熄。', '越過長夜，把天穹點燃。'],
  dimension_cleave: ['循著鱗紋，找出空間的縫隙。', '兩道流光交錯，連天幕也一同裂開。'],
  bijuu_beam: ['讓狂湧的力量聚成一點。', '三道洪流，從此處貫穿戰場。'],
  giga_drill: ['螺旋加速，凝成鑽鋒。', '向著無垠盡頭，貫穿天際吧。'],
  gate_of_babylon: ['金門列陣，諸兵聽令。', '以天地為鞘，喚醒最初之劍。'],
  excalibur: ['風幕退去，露出劍鋒。', '聚萬千星光，為信念開路。'],
  giant_orange_cat: ['地上的影子，怎麼愈來愈大？', '讓一雙肉墊，撼動整片戰場。'],
  shaohua_devour: ['聞到獵物的氣息了。', '有什麼巨獸，正從暗處靠近'],
  reaper_seal: ['以絲絲的黑線，換那道門開啟。', '伸出手來，把未竟之事一併封存。'],
  gate_of_heroes: ['以萬丈光芒，點亮此座標。', '跨過門扉，讓落地的震聲響徹戰場。'],
  black_coffin: ['以無光為壁，以長夜為棺。', '合上吧，讓最後一絲光也沉下去。'],
  world_stasis: ['指針，停在這一刻。', '等我走過之後，時間才准繼續。'],
  human_malice: ['所有炮口，都轉過來。', '笑一個。最後一發，就在我腳下。'],
  susanoo: ['以查克拉之焰，披上武神的甲。', '此身所在，我才是最強！'],
  susanoo_blue: ['蒼藍之焰，鑄成完全體武神。', '野獸在此刀下倒下，我才是木葉最強！'],
  starburst_stream: ['幫我撐10秒，雙刃已出鞘。', '在星光熄滅前，數完這十六刀。'],
  rainbow_bear: ['彩虹那端，有誰張開了雙臂？', '抓到你囉♡，接住這個大擁抱！'],
  hostile_takeover: ['價碼已定，撕開你們的盟約。', '轉身吧，向昨日的同伴出手。'],
  archangel_breath: ['展開雙翼，讓微光回到血脈。', '聽見了嗎？這是生命再度搏動。'],
  zero_equation: ['將未知數交給我。', '當最後一道等式成立，一切歸零。'],
};
const scarabWingChant = ['金屬翼脈依序點亮。', '展開雙翼，穿過沙塵。'] as const;
const firmamentChant = ['星圖已在足下展開。', '讓長夜記住這座碑。'] as const;
const throneChant = ['台階自沉寂中升起。', '王冠歸位，王座長存。'] as const;
const mountChants: Partial<Record<string, readonly [string, string]>> = {
  'mount-01': ['深海低鳴，潮流轉向。', '抬起雙翼，讓整片海隨我前行。'],
  'mount-03': ['翼架解鎖，推進器同步。', '座標確認。現在，升空！'],
  'mount-04': ['雲層裂開，雷聲沿著龍脊奔走。', '讓蒼穹記住這道龍影！'],
  'mount-16': ['龍羽翻起，白焰沿翼燃燒。', '乘著這道火光，越過天際！'],
  'mount-23': ['螺旋接上，鑽頭開始轉動。', '一口氣鑽出通往明天的路！'],
  'mount-25': ['第一束光，點亮沉睡的枝角。', '踏過長夜，讓大地重新甦醒。'],
  'mount-27': ['各部就位，合體核心點火。', '展開雙翼，帶我穿過雲端！'],
  'mount-38': ['重甲閉鎖，踏板落地。', '引擎全開，連大地都跟著震動！'],
  'mount-45': ['甲殼下的晶光，已經藏不住了。', '六足踏響，讓裂谷一路張開！'],
  'mount-47': ['幽焰沿蹄燃起，韁繩已握在手中。', '疾馳吧，讓夜色也追不上我！'],
  'mount-48': ['石鋼裂開，紅眼在塵中亮起。', '這不是怪獸，是神!'],
};
const trailChants: Partial<Record<string, readonly [string, string]>> = {
  'trail-black-hole': ['光已越過邊界。', '聽，萬物正墜向同一點。'],
  'trail-dragon-spine': ['赤鱗一節一節醒來。', '龍脊伏地，隨我前行。'],
};
const rewardChants: Partial<Record<string, readonly [string, string]>> = {
  'cosmetics:title-citizen': ['金印落下，城門為你敞開。', '從今以後，你就是其學的子民。'],
  'cosmetics:name-citizen': ['金印落下，刻上你的名字。', '從今以後，城中皆知你名。'],
  'cosmetics:title-demon-general': ['青龍睜眼，刀鋒映出赤焰。', '今夜，見魔關羽出陣。'],
  'cosmetics:scarab-wings': scarabWingChant,
  'cosmetics:amber-scarab-wings': scarabWingChant,
  'cosmetics:firmament-memorial': firmamentChant,
  'cosmetics:dusk-firmament-memorial': firmamentChant,
  'cosmetics:throne-memorial': throneChant,
  'cosmetics:frost-throne-memorial': throneChant,
  'entrances:arrival-coffin-dance': ['黑人抬轎，鼓點開路。', '今夜不送別，只迎我登場'],
  'entrances:arrival-math-dimension': ['萬象入式，星軌為盤。', '解開無窮，演算我的降臨。'],
  'entrances:arrival-delivery-scooter': ['穿過街燈，甩開長夜。', '你點的驚喜，現在送到！'],
  'frames:observatory': ['把星座對準刻度。', '讓這句話沿著天球的軌道飛去。'],
  'media:observatory': ['星儀轉到正北。', '讓每一次跳動，接上同一條星軌。'],
  'frames:abyssal-glass': ['把話說給沉海的珊瑚聽。', '看那道光，從深處浮上來。'],
  'media:abyssal-glass': ['氣泡在海床升起。', '讓旋律沿著潮流，一層層穿過琉璃。'],
  'frames:eclipse-theatre': ['請把最後一盞燈留給我。', '帷幕下沉，讓這句話登場。'],
  'media:eclipse-theatre': ['弦聲已起，日輪沉入黑幕。', '掌聲之前，請聽完這段序曲。'],
  'frames:mask': ['藏起真容，讓下一副面孔登場。', '字句掠過，滿座都是戲。'],
  'frames:dragon': ['舊金在餘燼裡閃動。', '讓每一行字，拖著一尾火光飛過。'],
  'frames:royal': ['帷幕拉開，讓燈光追上來。', '今晚的台詞，由你寫在半空。'],
  'media:triform': ['第一筆畫出軌跡，第二筆喚醒星光。', '第三筆落下，整座宇宙隨節拍轉動。'],
  'media:dragon': ['深處傳來低鳴，火心隨拍跳動。', '讓鼓聲掀開石門，照亮沉睡的金庫。'],
  'media:royal': ['席間燈火漸暗，樂池亮起。', '聽，那是整座劇院為你奏響的序曲。'],
  'sounds:ping-voice-amazing': ['滿場屏息，只等這一刻。', '把忍不住的情緒，爆出來吧！'],
  'sounds:ping-voice-gay-club': ['門後的節拍，已經響了三次。', '這是屬於甲方復權的時刻。'],
  'sounds:ping-voice-butt-party': ['把燈調暗一點', '後門一關，美味蜜汁即將上桌。'],
  'sounds:ping-voice-card-check': ['這不可能啊。', '這一手到底藏了什麼？翻開！'],
  'sounds:ping-voice-senior': ['走廊盡頭，傳來熟悉的紅茶。', '別回頭，前輩已經到了。'],
  'entrances:stitch-senbonzakura': ['刀鋒隨風散落。', '千瓣櫻花，為我開路。'],
  'entrances:stitch-black-coffin': ['隱隱透出渾濁的紋章，爬行的鐵之公主。', '知曉自身的無力吧！'],
  'entrances:stitch-stand-time': ['連一粒塵埃也停在半空。', '在時間追上來以前，我已到了。'],
  'entrances:stitch-chibaku-tensei': ['碎石浮起，地平線開始彎折。', '萬物歸向一點，天星自此成形。'],
  'backgrounds:aurora': ['風雪停歇，群峰沒入深夜。', '天邊升起流光，整片雪地跟著亮了。'],
  'backgrounds:mars': [
    '越過最後一片星海，赤色大地已在眼前。',
    '把足跡留在此刻，讓群星見證我們登陸。',
  ],
  'backgrounds:battlefield': [
    '硝煙遮住了天光，遠方仍有戰鼓迴盪。',
    '踏過焦土，讓這片戰場記住你的名字。',
  ],
};
const summonStyles = computed(() =>
  props.preview && props.item.kind === 'attacks'
    ? effects.filter(
        (effect) => 'summonStyle' in effect && (effect.rewardOf ?? effect.id) === props.item.id,
      )
    : [],
);
const selectedStyle = ref('');
const shownAttack = computed(() => selectedStyle.value || props.item.id);
function selectStyle(id: string | number | null | undefined) {
  if (summonStyles.value.some((style) => style.id === id)) selectedStyle.value = String(id);
}
const shaohua = computed(() => props.attackId === 'shaohua_devour');
const chant = computed(() => {
  if (props.item.kind === 'attacks' && attackChants[props.item.id])
    return attackChants[props.item.id];
  if (props.attackId && attackChants[props.attackId]) return attackChants[props.attackId];
  if (props.item.kind === 'cosmetics' && props.item.rarity === 'legendary') {
    const item = cosmetic(props.item.id);
    if (item?.slot === 'mount') return mountChants[item.variantOf || item.id];
    if (item?.slot === 'trail') return trailChants[item.variantOf || item.id];
  }
  const variant = entrance.value && entranceVariant(entrance.value);
  return rewardChants[variant ? 'entrances:' + variant.variantOf : props.item.key];
});
const chantMs = 6800;
const showcaseMs = computed(() => (props.attackId === 'susanoo' ? 5300 : 4880));
const chantCues = [
  'gacha-chant-you-say-run',
  'gacha-chant-il-vento-doro',
  'gacha-chant-attack-on-titan',
  'gacha-chant-swordland',
  'gacha-chant-unicorn',
] as const;
let transition: ReturnType<typeof setTimeout> | undefined;
let end: ReturnType<typeof setTimeout> | undefined;
let release: (() => void) | undefined;
let chantMusic: HTMLAudioElement | undefined;
let showcaseElapsed = false;

function stopChantMusic() {
  const clip = chantMusic;
  chantMusic = undefined;
  AudioSettings?.stopEffect(clip);
}

function closeAfterShowcase() {
  if (showcaseElapsed && !chantMusic && !document.hidden) emit('close');
}

function showReward() {
  showing.value = true;
  void nextTick(() => {
    if (document.activeElement === stage.value) back.value?.$el.focus({ preventScroll: true });
  });
}
function playVoice() {
  stopChantMusic();
  emit('voice', props.item);
}

function stopMotion() {
  clearTimeout(transition);
  clearTimeout(end);
  showcaseElapsed = false;
  if (!document.hidden) stopChantMusic();
  moving.value = false;
  showReward();
  emit('silence');
}

onMounted(() => {
  if (!props.spectator) stage.value?.focus({ preventScroll: true });
  if (!motionAllowed()) {
    showReward();
    return;
  }
  moving.value = true;
  if (props.preview) {
    showReward();
    release = watchMotionCancellation(stopMotion);
    return;
  }
  if (chant.value) {
    const elapsed = props.elapsedMs ?? 0;
    if (elapsed >= chantMs) showReward();
    else {
      if (elapsed < 600) {
        emit('silence');
        const cue = chantCues[Math.floor(Math.random() * chantCues.length)];
        if (cue)
          chantMusic = AudioSettings?.playEffect?.(cue, {
            onStop(clip) {
              if (chantMusic !== clip) return;
              chantMusic = undefined;
              closeAfterShowcase();
            },
          });
      }
      transition = setTimeout(showReward, chantMs - elapsed);
    }
  } else {
    showReward();
  }
  if (!props.spectator)
    end = setTimeout(
      () => {
        showcaseElapsed = true;
        closeAfterShowcase();
      },
      showcaseMs.value + (chant.value ? chantMs : 0),
    );
  release = watchMotionCancellation(stopMotion);
});
onBeforeUnmount(() => {
  clearTimeout(transition);
  clearTimeout(end);
  stopChantMusic();
  release?.();
});
</script>

<template>
  <section class="gacha-spotlight" :class="{ 'is-moving': moving }" :data-rarity="item.rarity">
    <div class="gacha-spotlight-title" role="status">
      <template v-if="showing">
        <div class="gacha-spotlight-badges">
          <UiBadge :tone="tones[item.rarity]">{{ gachaItemDetails(item) }}</UiBadge>
          <UiBadge v-if="area">範圍招式</UiBadge>
        </div>
        <UiHeading :level="2" kind="card">{{ item.label }}</UiHeading>
      </template>
    </div>
    <div
      ref="stage"
      class="gacha-spotlight-stage"
      :data-kind="item.kind"
      :aria-label="showing ? item.label + '效果演示' : '獎品演出'"
      role="group"
      tabindex="-1"
    >
      <span
        v-if="moving && !showing && chant"
        class="gacha-spotlight-ring"
        :style="{ animationDuration: `${chantMs}ms` }"
        aria-hidden="true"
      />
      <p
        v-if="moving && !showing && chant"
        class="gacha-spotlight-chant"
        :style="{ '--chant-offset': `-${elapsedMs ?? 0}ms` }"
      >
        <span>{{ chant[0] }}</span>
        <span>{{ chant[1] }}</span>
      </p>
      <div v-if="showing" :key="replay" class="gacha-spotlight-art">
        <span v-if="moving && shaohua" class="gacha-spotlight-target" aria-hidden="true"
          ><UiIcon name="users"
        /></span>
        <AttackArtwork
          v-if="moving && item.kind === 'attacks'"
          :effect="shownAttack"
          :play-key="item.key"
        />
        <EntrancePreview
          v-else-if="moving && entrance"
          :effect="entrance"
          frameless
          :image="image || '/assets/characters/community-asian-neutral.webp'"
          :name="name"
          :size="128"
        />
        <LobbyBackgroundArt v-else-if="item.kind === 'backgrounds'" :id="item.id" fit="contain" />
        <FramePreview
          v-else-if="item.kind === 'frames' || item.kind === 'media'"
          :class="{ 'game-barrage-static': !moving }"
          :frame="item.id"
          :kind="item.kind === 'media' ? 'media' : 'barrage'"
          :name="name"
          :message="item.label"
        />
        <UiIcon v-else-if="item.kind === 'sounds'" name="sound" class="gacha-spotlight-voice" />
        <SceneCosmeticPreview
          v-else-if="item.kind === 'cosmetics'"
          :id="item.id"
          :image="image"
          :name="name"
          frameless
        />
        <GachaRewardThumbnail v-else :kind="item.kind" :effect="item.id" frameless />
      </div>
    </div>
    <div class="gacha-spotlight-actions">
      <UiField
        v-if="summonStyles.length > 1"
        control="select"
        label="須佐能乎造型"
        label-hidden
        :model-value="shownAttack"
        @update:model-value="selectStyle"
      >
        <option
          v-for="style in summonStyles"
          :key="style.id"
          :value="style.id"
          :title="style.label"
          >{{ effectVersionLabel(style, summonStyles[0]) }}</option
        >
      </UiField>
      <UiButton
        v-if="
          preview && moving && (item.kind === 'attacks' || entrance || item.kind === 'backgrounds')
        "
        label="重播特效"
        icon="replay"
        @click="replay++"
      />
      <MediaFrameSurface v-if="item.kind === 'sounds' && showing && !spectator"
        ><UiButton label="播放語音" icon="sound" @click="playVoice"
      /></MediaFrameSurface>
      <UiButton
        v-if="showing && !spectator"
        ref="back"
        :label="preview ? '關閉預覽' : '返回卡片'"
        variant="primary"
        @click="emit('close')"
      />
    </div>
  </section>
</template>

<style scoped>
.gacha-spotlight {
  --gacha-spotlight-color: var(--stitch-artwork-swatch-60a5fa);
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  gap: var(--stitch-space-16);
  inline-size: min(100%, 76rem);
  block-size: 100%;
  margin-inline: auto;
}
.gacha-spotlight[data-rarity='epic'] {
  --gacha-spotlight-color: var(--stitch-artwork-swatch-c084fc);
}
.gacha-spotlight[data-rarity='legendary'] {
  --gacha-spotlight-color: var(--stitch-primary);
}
.gacha-spotlight-title {
  display: grid;
  justify-items: center;
  gap: var(--stitch-space-8);
  text-align: center;
  overflow-wrap: anywhere;
  min-block-size: calc(var(--stitch-space-48) + var(--stitch-space-16));
}
.gacha-spotlight-title :deep(.ui-heading[data-kind='card']) {
  font-size: var(--stitch-text-page);
}
.gacha-spotlight-badges,
.gacha-spotlight-actions {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: var(--stitch-gap-controls);
}
.gacha-spotlight-actions {
  min-block-size: var(--stitch-control-height);
}
.gacha-spotlight-stage {
  position: relative;
  display: grid;
  place-items: center;
  isolation: isolate;
  overflow: hidden;
  border: var(--stitch-border);
  border-radius: var(--stitch-radius-panel);
  color: var(--stitch-artwork-preview-ink);
  background:
    radial-gradient(
      ellipse at center,
      color-mix(in srgb, var(--gacha-spotlight-color) 30%, transparent),
      transparent 65%
    ),
    var(--stitch-artwork-preview-bg);
}
.gacha-spotlight-stage[data-kind='entrances'] {
  border: 0;
  border-radius: 0;
  background: transparent;
}
.gacha-spotlight-ring {
  grid-area: 1 / 1;
  inline-size: min(70%, 23rem);
  aspect-ratio: 1;
  border: var(--stitch-border-strong);
  border-color: var(--gacha-spotlight-color);
  border-radius: var(--stitch-radius-pill);
  box-shadow:
    inset 0 0 var(--stitch-space-32) var(--gacha-spotlight-color),
    0 0 var(--stitch-space-48) var(--gacha-spotlight-color);
  animation: gacha-ring-open ease-out both;
}
.gacha-spotlight-chant {
  grid-area: 1 / 1;
  z-index: 1;
  display: grid;
  gap: var(--stitch-space-12);
  margin: var(--stitch-space-16);
  font-size: clamp(var(--stitch-text-body), 3vw, var(--stitch-text-page));
  font-weight: var(--stitch-weight-title);
  text-align: center;
}
.gacha-spotlight-chant span {
  animation: gacha-chant-appear 850ms ease-out both;
  animation-delay: var(--chant-offset, 0ms);
}
.gacha-spotlight-chant span + span {
  animation-delay: calc(3900ms + var(--chant-offset, 0ms));
}
.gacha-spotlight-art {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}
.is-moving .gacha-spotlight-art {
  animation: gacha-art-appear 400ms ease-out both;
}
.gacha-spotlight-art :deep(.vue-frame-preview-viewport) {
  inline-size: min(96%, 38rem);
  block-size: min(90%, 22rem);
}
.gacha-spotlight-art :deep(.entrance-preview) {
  inline-size: min(100%, 44rem);
}
.gacha-spotlight-art :deep(.cosmetic-preview.is-frameless) {
  inline-size: min(88%, 16rem);
}
.gacha-spotlight-art :deep(.entrance-stage) {
  block-size: clamp(9rem, 44dvh, 25rem);
}
.gacha-spotlight-voice {
  color: var(--gacha-spotlight-color);
}
.gacha-spotlight-voice :deep(svg) {
  inline-size: var(--stitch-space-48);
  block-size: var(--stitch-space-48);
}
.gacha-spotlight-target {
  position: absolute;
  inset: 50% auto auto 58%;
  display: grid;
  place-items: center;
  inline-size: var(--stitch-control-height);
  aspect-ratio: 1;
  color: var(--stitch-artwork-preview-ink);
  border: var(--stitch-border-strong);
  border-color: currentColor;
  border-radius: var(--stitch-radius-pill);
  transform: translate(-50%, -50%);
  opacity: 0.8;
  /* Match the tracking demo's contact and bite in createNewAttack. */
  animation: gacha-target-swallow 400ms ease-in 2200ms forwards;
}
@keyframes gacha-target-swallow {
  to {
    transform: translate(-80%, -10%) scale(0.08);
    opacity: 0;
  }
}
@keyframes gacha-ring-open {
  from {
    transform: scale(0.22);
    opacity: 0.25;
  }
  85% {
    transform: scale(0.65);
    opacity: 0.75;
  }
  93% {
    transform: scale(0.95);
    opacity: 1;
  }
  to {
    transform: scale(1.7);
    opacity: 0;
  }
}
@keyframes gacha-art-appear {
  from {
    opacity: 0.2;
    transform: scale(0.96);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes gacha-chant-appear {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .gacha-spotlight-ring,
  .gacha-spotlight-target,
  .gacha-spotlight-chant span,
  .is-moving .gacha-spotlight-art {
    animation: none;
  }
}
</style>
