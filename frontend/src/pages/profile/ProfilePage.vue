<script setup lang="ts">
import { sizedImage } from '../../services/image-size';
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { useProfileStore } from '../../stores/profile';
import { useMutation } from '../../composables/mutation';
import { useExpressionSound } from '../../composables/expression-sound';
import { readAppearance } from '../../contracts/profile';
import type { Appearance, Character } from '../../contracts/profile';
import { record, text } from '../../services/validation';
import { fileBase64 } from '../../services/files';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import UiDialog from '../../components/UiDialog.vue';
import ImageChoiceGrid from '../../components/ImageChoiceGrid.vue';
import ImageSourceField from '../../components/ImageSourceField.vue';
import StatusSlot from '../../components/StatusSlot.vue';
import ExpressionEditor from '../../components/ExpressionEditor.vue';
import UiFilePick from '../../components/UiFilePick.vue';
import UiField from '../../components/UiField.vue';
import UiHeading from '../../components/UiHeading.vue';
import UiPanel from '../../components/UiPanel.vue';
import UiList from '../../components/UiList.vue';
import UiListRow from '../../components/UiListRow.vue';
import UiChoiceCard from '../../components/UiChoiceCard.vue';
import UiNotice from '../../components/UiNotice.vue';

const profile = useProfileStore();
const noticeKeys = reactive({ save: 0, share: 0, create: 0, expression: 0, sound: 0, leave: 0 });
const appearance = ref<Appearance | null>(null),
  savedKey = ref<string | null>(null);
const characters = computed(() => profile.data?.characters || []);
const selected = computed(
  () => characters.value.find((c) => c.id === appearance.value?.characterId) || characters.value[0],
);
const ownArtworks = computed(() => (profile.data?.artworks || []).filter((a) => a.owned));
// Mirrors MAX_CHARACTERS / MAX_CUSTOM_EXPRESSIONS in src/profiles/uploads.js.
const MAX_CHARACTERS = 20,
  MAX_CUSTOM_EXPRESSIONS = 15;
const ownedCount = computed(
  () => (profile.data?.characters || []).filter((c) => c.owned && c.id.startsWith('user:')).length,
);
const characterLimitReached = computed(() => ownedCount.value >= MAX_CHARACTERS);
const expressionLimitReached = computed(
  () =>
    Object.keys(selected.value?.expressions || {}).filter((key) => key.startsWith('emote-'))
      .length >= MAX_CUSTOM_EXPRESSIONS,
);
const key = (value: Appearance | null) =>
  value ? JSON.stringify([value.characterId, value.expression]) : '';
let selectionVersion = 0;
watch(
  () => key(appearance.value),
  () => {
    selectionVersion++;
  },
  { flush: 'sync' },
);
const saveAction = useMutation(),
  sharingAction = useMutation(),
  createAction = useMutation(),
  expressionAction = useMutation();
const { pending: savePending, message: saveMessage, failed: saveFailed } = saveAction;
const { pending: sharePending, message: shareMessage, failed: shareFailed } = sharingAction;
const { pending: createPending, message: createMessage, failed: createFailed } = createAction;
const {
  pending: expressionPending,
  message: expressionMessage,
  failed: expressionFailed,
} = expressionAction;
const createName = ref(''),
  expressionName = ref('');
const createFile = shallowRef<File | null>(null),
  expressionFile = shallowRef<File | null>(null);
const createArtwork = ref<string | null>(null),
  expressionArtwork = ref<string | null>(null);
const createSource = ref<InstanceType<typeof ImageSourceField> | null>(null),
  expressionSource = ref<InstanceType<typeof ImageSourceField> | null>(null);
const createForm = ref<HTMLFormElement | null>(null),
  expressionForm = ref<HTMLFormElement | null>(null),
  createDialog = ref<InstanceType<typeof UiDialog> | null>(null),
  expressionDialog = ref<InstanceType<typeof UiDialog> | null>(null);
const soundTarget = computed(() => ({
  character: selected.value,
  expression: appearance.value?.expression || 'neutral',
}));
const {
  pending: soundPending,
  message: soundMessage,
  failed: soundFailed,
  file: soundFile,
  input: soundInput,
  sound,
  editable: soundEditable,
  choose: selectSoundFile,
  upload: uploadSound,
  remove: removeSound,
  preview: playSoundPreview,
} = useExpressionSound(soundTarget, profile.load);
const actionKeys = ['save', 'share', 'create', 'expression', 'sound'] as const;
watch(
  [savePending, sharePending, createPending, expressionPending, soundPending],
  (values, previous) => {
    for (const [index, key] of actionKeys.entries()) {
      if (previous[index] && !values[index]) noticeKeys[key]++;
    }
  },
  { flush: 'sync' },
);
const soundField = ref<InstanceType<typeof UiFilePick> | null>(null);
// Keep both the visible pick and native input in sync with upload/remove/target resets.
function bindSoundField(field: unknown) {
  soundField.value = field as InstanceType<typeof UiFilePick> | null;
  soundInput.value = soundField.value?.input ?? null;
}
watch(
  soundFile,
  (value) => {
    if (!value) soundField.value?.clear();
  },
  { flush: 'sync' },
);
function chooseSound(value: File | null) {
  noticeKeys.sound++;
  selectSoundFile(value);
}
function previewSound() {
  if (soundPending.value || !sound.value) return;
  noticeKeys.sound++;
  playSoundPreview();
}
const expressionLabel = (character: Character | undefined, expression: string) =>
  character?.labels[expression] || profile.data?.expressionLabels[expression] || expression;
const groups = computed(() =>
  [
    {
      id: 'builtin-characters',
      title: '內建角色',
      items: characters.value.filter((c) => c.id.startsWith('builtin:')),
      empty: '',
    },
    {
      id: 'my-characters',
      title: '我的作品',
      items: characters.value.filter((c) => c.owned),
      empty: '還沒有作品。按＋上傳角色，可用自己的圖片或繪畫圖庫的作品。',
    },
    {
      id: 'shared-characters',
      title: '好友分享',
      items: characters.value.filter((c) => c.id.startsWith('user:') && !c.owned),
      empty: '目前沒有好友分享的角色。',
    },
  ].map((group) => ({
    ...group,
    items: group.items.map((c) => ({
      id: c.id,
      label: c.name,
      url: c.expressions.neutral || '',
      ariaLabel: '選擇' + c.name + '，' + c.source,
      caption:
        Object.keys(c.expressions).length +
        ' 種表情' +
        (c.id.startsWith('user:')
          ? c.owned
            ? c.shared
              ? ' · 已分享'
              : ' · 僅自己可選'
            : ' · ' + c.source
          : ''),
    })),
  })),
);
const expressions = computed(() =>
  Object.entries(selected.value?.expressions || {}).map(([id, url]) => ({
    id,
    url,
    label: expressionLabel(selected.value, id),
    ariaLabel: '顯示' + expressionLabel(selected.value, id) + '表情',
  })),
);
watch(
  () => profile.data,
  (data) => {
    if (!data) return;
    if (savedKey.value !== null) {
      if (
        appearance.value &&
        !data.characters.some((c) => c.id === appearance.value?.characterId)
      ) {
        appearance.value = { ...data.appearance };
        saveMessage.value = '原角色已無法使用，已切換為可用角色；請重新保存。';
      }
      return;
    }
    appearance.value = { ...data.appearance };
    savedKey.value = key(appearance.value);
    const query = new URLSearchParams(location.search),
      requested = data.characters.find((c) => c.id === query.get('character'));
    if (requested) {
      const expression = query.get('expression') || 'neutral';
      appearance.value = {
        version: 5,
        characterId: requested.id,
        expression: requested.expressions[expression] ? expression : 'neutral',
      };
    }
    const artwork = ownArtworks.value.find((a) => a.id === query.get('artwork'));
    if (artwork) {
      createArtwork.value = expressionArtwork.value = artwork.id;
      saveMessage.value = `已選擇圖庫作品「${artwork.name}」。可在「我的作品」按＋建立角色，或選擇自己的角色後按「新增表情」。`;
    }
  },
);
let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleAutoSave() {
  if (autoSaveTimer) clearTimeout(autoSaveTimer);
  if (!dirty.value) {
    saveMessage.value = '已自動套用，遊戲座位會同步更新。';
    saveFailed.value = false;
    return;
  }
  saveMessage.value = '正在自動套用…';
  saveFailed.value = false;
  autoSaveTimer = setTimeout(() => {
    autoSaveTimer = null;
    if (dirty.value) void save();
    else saveMessage.value = '已自動套用，遊戲座位會同步更新。';
  }, 240);
}
function chooseCharacter(id: string) {
  appearance.value = { version: 5, characterId: id, expression: 'neutral' };
  scheduleAutoSave();
}
function chooseExpression(expression: string) {
  if (appearance.value) appearance.value = { ...appearance.value, expression };
  scheduleAutoSave();
}
async function save(): Promise<boolean> {
  return saveAction.run(async (request) => {
    if (!appearance.value) throw Error('請先選擇角色');
    const draft = { ...appearance.value },
      epoch = selectionVersion;
    const result = readAppearance(
      record(await request('/api/profile/appearance', draft)).appearance,
    );
    savedKey.value = key(result);
    if (profile.data) profile.data = { ...profile.data, appearance: result };
    if (epoch === selectionVersion) {
      appearance.value = result;
      saveMessage.value = '已自動套用，遊戲座位會同步更新。';
    } else {
      saveMessage.value = '正在套用最新選擇…';
      scheduleAutoSave();
    }
    window.dispatchEvent(new Event('profile-updated'));
  });
}
async function toggleSharing() {
  const character = selected.value;
  if (!character?.owned) return;
  await sharingAction.run(async (request) => {
    await request(`/api/profile/characters/${encodeURIComponent(character.id.slice(5))}/sharing`, {
      shared: !character.shared,
    });
    const loaded = await profile.load();
    shareMessage.value =
      (character.shared ? '已停止分享；選用這位角色的好友會恢復預設角色。' : '已分享到好友圖庫。') +
      (loaded ? '' : '圖庫暫時無法更新，請重新載入。');
  });
}
async function imagePayload(artworkId: string | null, file: File | null) {
  if (artworkId) return { artworkId };
  if (!file) throw Error('請選擇不超過 4 MB 的圖片');
  if (file.type && !['image/png', 'image/gif', 'image/webp'].includes(file.type))
    throw Error('僅接受 PNG、GIF 或 WebP 圖片');
  return { mime: file.type, base64: await fileBase64(file, 4 * 1024 * 1024) };
}
async function createCharacter(): Promise<boolean> {
  let ready = false;
  const completed = await createAction.run(async (request) => {
    const epoch = selectionVersion,
      image = await imagePayload(createArtwork.value, createFile.value);
    const result = record(
      await request('/api/profile/characters', { name: createName.value, ...image }),
    );
    const id = text(result.id);
    if (!id) throw Error('建立角色失敗，請重試。');
    createName.value = '';
    createSource.value?.clear();
    ready = await profile.load();
    if (ready && epoch === selectionVersion) {
      appearance.value = { version: 5, characterId: id, expression: 'neutral' };
      scheduleAutoSave();
    }
    createMessage.value = '主角色已建立' + (ready ? '' : '；圖庫暫時無法更新，請重新載入後選取。');
  });
  return completed && ready;
}
async function addExpression(): Promise<boolean> {
  let ready = false;
  const completed = await expressionAction.run(async (request) => {
    const character = selected.value;
    if (!character?.owned) throw Error('請先選擇自己的角色');
    const epoch = selectionVersion,
      image = await imagePayload(expressionArtwork.value, expressionFile.value);
    const result = record(
      await request(`/api/profile/characters/${encodeURIComponent(character.id.slice(5))}/emotes`, {
        name: expressionName.value.trim(),
        ...image,
      }),
    );
    const expression = text(result.expression);
    if (!expression) throw Error('新增表情失敗，請重試。');
    expressionName.value = '';
    expressionSource.value?.clear();
    ready = await profile.load();
    if (ready && epoch === selectionVersion && appearance.value?.characterId === character.id)
      appearance.value = { ...appearance.value, expression };
    expressionMessage.value =
      '表情圖片已新增' + (ready ? '' : '；圖庫暫時無法更新，請重新載入後選取。');
    saveMessage.value = '表情已新增到角色。若要將它設為預設外觀，再按「保存角色」。';
  });
  return completed && ready;
}
// Uploads live in their own dialogs; closing one discards its unsent draft.
function openCreate(trigger: HTMLElement) {
  void createDialog.value?.open(trigger);
}
function openExpression(trigger: HTMLElement) {
  void expressionDialog.value?.open(trigger);
}
function discardCreate() {
  if (createPending.value) return;
  createName.value = '';
  createFile.value = null;
  createArtwork.value = null;
}
function discardExpression() {
  if (expressionPending.value) return;
  expressionName.value = '';
  expressionFile.value = null;
  expressionArtwork.value = null;
}
async function submitCreate() {
  if (await createCharacter()) createDialog.value?.close();
}
async function submitExpression() {
  if (await addExpression()) expressionDialog.value?.close();
}
const createDraft = computed(
  () => !!(createName.value.trim() || createFile.value || createArtwork.value),
);
const expressionDraft = computed(
  () => !!(expressionName.value.trim() || expressionFile.value || expressionArtwork.value),
);
const anyPending = computed(
  () =>
    savePending.value ||
    sharePending.value ||
    createPending.value ||
    expressionPending.value ||
    soundPending.value,
);
const dirty = computed(
  () =>
    savedKey.value !== null &&
    (key(appearance.value) !== savedKey.value ||
      createDraft.value ||
      expressionDraft.value ||
      !!soundFile.value ||
      anyPending.value),
);
const leaveDialog = ref<InstanceType<typeof UiDialog> | null>(null),
  leavePending = ref(false),
  leaveMessage = ref('');
watch(
  leavePending,
  (value, previous) => {
    if (previous && !value) noticeKeys.leave++;
  },
  { flush: 'sync' },
);
let nextUrl: string | null = null,
  allowLeave = false,
  leaveGeneration = 0;
function leave() {
  const url = nextUrl;
  if (!url) return;
  nextUrl = null;
  allowLeave = true;
  leaveDialog.value?.close();
  location.assign(url);
}
async function saveAndLeave() {
  if (leavePending.value || !nextUrl) return;
  const epoch = leaveGeneration,
    active = () => nextUrl !== null && epoch === leaveGeneration;
  leavePending.value = true;
  leaveMessage.value = '正在儲存…';
  try {
    let complete = !anyPending.value;
    if (complete && createDraft.value)
      complete = !!createForm.value?.reportValidity() && (await createCharacter());
    if (!active()) return;
    if (complete && expressionDraft.value)
      complete = !!expressionForm.value?.reportValidity() && (await addExpression());
    if (!active()) return;
    if (complete && soundFile.value) complete = await uploadSound();
    if (!active()) return;
    if (complete && key(appearance.value) !== savedKey.value) complete = await save();
    if (!active()) return;
    if (complete && !dirty.value) leave();
    else leaveMessage.value = '尚未儲存完成。請完成必填欄位，或回到頁面查看錯誤後重試。';
  } catch (error) {
    if (active())
      leaveMessage.value = error instanceof Error ? error.message : '儲存失敗，已保留目前頁面。';
  } finally {
    leavePending.value = false;
  }
}
function interceptLink(event: MouseEvent) {
  const link =
    event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
  if (
    !link ||
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    link.hasAttribute('download') ||
    (link.target && link.target !== '_self') ||
    !dirty.value
  )
    return;
  const url = new URL(link.href, location.href);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    (url.origin === location.origin &&
      url.pathname === location.pathname &&
      url.search === location.search)
  )
    return;
  event.preventDefault();
  leaveGeneration++;
  nextUrl = url.href;
  leaveMessage.value = '';
  void leaveDialog.value?.open(link);
}
function beforeUnload(event: BeforeUnloadEvent) {
  if (!allowLeave && dirty.value) {
    event.preventDefault();
    event.returnValue = '';
  }
}
function pageShow() {
  allowLeave = false;
  nextUrl = null;
}
function cancelLeave() {
  leaveGeneration++;
  nextUrl = null;
}
onMounted(() => {
  void profile.load();
  document.addEventListener('click', interceptLink);
  window.addEventListener('beforeunload', beforeUnload);
  window.addEventListener('pageshow', pageShow);
});
onBeforeUnmount(() => {
  if (autoSaveTimer) clearTimeout(autoSaveTimer);
  document.removeEventListener('click', interceptLink);
  window.removeEventListener('beforeunload', beforeUnload);
  window.removeEventListener('pageshow', pageShow);
});
</script>
<template>
  <div class="page-heading profile-heading">
    <UiHeading :level="1" kind="page">我的角色</UiHeading>
    <p>選用內建或好友分享的角色，也可自己畫。</p>
  </div>
  <div class="profile-load-slot" role="status">
    <span v-if="profile.loading">正在載入角色圖庫…</span>
    <template v-else-if="profile.error">
      <span class="resource-error">{{ profile.error }}</span>
      <UiButton icon="refresh" label="重新載入角色圖庫" @click="profile.load()" />
    </template>
  </div>
  <div class="profile-layout">
    <UiPanel class="profile-preview-card" aria-labelledby="profile-preview-title">
      <UiHeading id="profile-preview-title">角色預覽</UiHeading>
      <div class="profile-preview-image">
        <img
          v-if="selected"
          id="preview"
          :src="
            sizedImage(
              selected.expressions[appearance?.expression || 'neutral'] ||
                selected.expressions.neutral,
              512,
            )
          "
          :alt="
            selected.name + '－' + expressionLabel(selected, appearance?.expression || 'neutral')
          "
        />
        <span v-else>正在載入角色…</span>
      </div>
      <p class="profile-preview-name">{{ selected?.name || '選擇今晚的角色' }}</p>
      <section class="profile-expression-section" aria-labelledby="profile-expression-title">
        <UiHeading :level="3" id="profile-expression-title">表情</UiHeading>
        <UiList
          id="expressions"
          class="profile-expression-choices"
          aria-labelledby="profile-expression-title"
        >
          <UiListRow
            v-for="expression in expressions"
            :key="expression.id"
            :active="appearance?.expression === expression.id"
            ><UiButton
              variant="ghost"
              :label="expression.label"
              :aria-pressed="appearance?.expression === expression.id"
              @click="chooseExpression(expression.id)"
          /></UiListRow>
        </UiList>
      </section>
      <footer class="profile-preview-actions">
        <UiButton
          v-if="saveFailed || dirty"
          id="save"
          variant="primary"
          icon="save"
          :label="saveFailed ? '重試套用' : '立即套用'"
          :pending="savePending"
          :disabled="!appearance"
          @click="save"
        />
        <UiLink
          id="open-studio"
          class="profile-studio-link"
          icon="edit"
          label="開啟我的繪畫圖庫"
          href="/studio"
        />
        <StatusSlot
          id="message"
          :message="saveMessage || (appearance && !dirty ? '點選角色或表情即自動套用' : '')"
          :error="saveFailed"
          :notice-key="noticeKeys.save"
        />
      </footer>
      <ExpressionEditor
        v-if="selected && appearance"
        :character="selected"
        :expression="appearance.expression"
        @changed="
          (removed) => {
            if (removed) chooseExpression('neutral');
            profile.load();
          }
        "
        ><template #actions
          ><div class="expression-add-row"
            ><UiButton
              id="open-upload-expression"
              icon="add"
              :label="
                expressionLimitReached ? `表情已達上限（${MAX_CUSTOM_EXPRESSIONS} 個）` : '新增表情'
              "
              :disabled="expressionPending || expressionLimitReached"
              @click="openExpression($event.currentTarget as HTMLElement)" /></div></template
        ><template v-if="soundEditable" #sound
          ><UiPanel
            id="expression-sound"
            class="expression-sound"
            aria-labelledby="expression-sound-heading"
            ><UiHeading :level="3" id="expression-sound-heading">表情音效</UiHeading
            ><div class="expression-sound-actions"
              ><span id="expression-sound-duration">{{
                sound
                  ? `已設定 ${(sound.durationMs / 1000).toFixed(2).replace(/0$/, '')} 秒音效`
                  : '尚未設定音效'
              }}</span
              ><UiButton
                v-if="sound"
                id="preview-expression-sound"
                icon="sound"
                label="試聽音效"
                :disabled="soundPending"
                @click="previewSound" /><UiButton
                v-if="sound"
                id="remove-expression-sound"
                icon="remove"
                label="移除音效"
                :pending="soundPending"
                @click="removeSound" /></div
            ><details class="expression-sound-drawer">
              <summary>{{ sound ? '更換表情音效' : '上傳表情音效' }}</summary>
              <form
                id="upload-expression-sound"
                class="expression-sound-upload"
                :aria-busy="soundPending"
                @submit.prevent="uploadSound"
                ><UiFilePick
                  :ref="bindSoundField"
                  input-id="expression-sound-file"
                  label="選擇音檔"
                  accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm,.opus"
                  :current="
                    sound
                      ? `目前：${(sound.durationMs / 1000).toFixed(2).replace(/0$/, '')} 秒音效`
                      : '目前：尚未設定音效'
                  "
                  :disabled="soundPending"
                  @change="chooseSound"
                /><UiButton
                  id="save-expression-sound"
                  type="submit"
                  icon="upload"
                  label="上傳音效"
                  :pending="soundPending"
                /><p>上限 10 秒、10 MB。可用格式依瀏覽器而定。</p></form
              > </details
            ><StatusSlot
              id="expression-sound-status"
              :message="soundMessage"
              :notice-key="noticeKeys.sound"
              :error="soundFailed" /></UiPanel></template
      ></ExpressionEditor>
      <!-- Friends' characters: the author's sound can only be previewed. -->
      <UiPanel
        v-if="appearance?.expression !== 'neutral' && !soundEditable && sound"
        id="expression-sound"
        class="expression-sound"
        aria-labelledby="expression-sound-heading"
        ><UiHeading :level="3" id="expression-sound-heading">表情音效</UiHeading
        ><p id="expression-sound-description"
          >「{{
            expressionLabel(selected, appearance?.expression || '')
          }}」的音效由角色作者設定。</p
        ><div class="expression-sound-actions"
          ><span id="expression-sound-duration"
            >已設定 {{ (sound.durationMs / 1000).toFixed(2).replace(/0$/, '') }} 秒音效</span
          ><UiButton
            id="preview-expression-sound"
            icon="sound"
            label="試聽音效"
            :disabled="soundPending"
            @click="previewSound" /></div
        ><StatusSlot
          id="expression-sound-status"
          :message="soundMessage"
          :error="soundFailed"
          :notice-key="noticeKeys.sound"
      /></UiPanel>
    </UiPanel>
    <UiPanel class="profile-gallery-card" aria-labelledby="profile-gallery-title">
      <header class="profile-gallery-heading">
        <UiHeading id="profile-gallery-title">角色圖庫</UiHeading>
        <p>好友分享的角色可以直接選用；只有作者能編輯自己的作品。</p>
      </header>
      <section
        v-for="group in groups"
        :key="group.id"
        class="preset-section"
        :aria-labelledby="group.id + '-title'"
      >
        <UiHeading :level="3" :id="group.id + '-title'">{{ group.title }}</UiHeading>
        <ImageChoiceGrid
          :id="group.id"
          :items="group.items"
          :model-value="selected?.id || ''"
          @update:model-value="chooseCharacter"
          ><template v-if="group.id === 'my-characters'" #append
            ><UiChoiceCard
              id="open-create-character"
              class="vue-image-choice preset-card profile-add-card"
              action
              :label="characterLimitReached ? `角色已達上限（${MAX_CHARACTERS} 個）` : '上傳新角色'"
              :disabled="createPending || characterLimitReached"
              @click="openCreate($event.currentTarget as HTMLElement)"
              ><span class="profile-add-icon" aria-hidden="true">＋</span
              ><small>{{ ownedCount }} / {{ MAX_CHARACTERS }}</small></UiChoiceCard
            ></template
          ></ImageChoiceGrid
        >
        <UiNotice
          v-if="!group.items.length && group.empty"
          class="gallery-empty"
          :message="group.empty"
          persistent
        />
      </section>
      <UiPanel
        v-if="selected?.owned"
        as="div"
        density="compact"
        id="sharing-controls"
        class="sharing-controls"
        ><span>{{
          selected.shared ? '好友可在圖庫選用這位角色與表情。' : '目前只有你可以選用這位角色。'
        }}</span
        ><UiButton
          id="toggle-sharing"
          :icon="selected.shared ? 'lock' : 'users'"
          :label="selected.shared ? '停止分享' : '分享給會員'"
          :pending="sharePending"
          @click="toggleSharing" /></UiPanel
      ><StatusSlot :message="shareMessage" :error="shareFailed" :notice-key="noticeKeys.share" />
    </UiPanel>
  </div>
  <UiDialog
    ref="createDialog"
    class="profile-upload-dialog"
    title="上傳角色"
    :dismissible="!createPending"
    @closed="discardCreate"
    ><p class="profile-upload-hint"
      >主圖片會作為平常顯示的外觀。可上傳 PNG、GIF、WebP（每張最多 4
      MB，可拖放），或從繪畫圖庫選一張作品。</p
    ><form
      id="create-character"
      ref="createForm"
      class="character-upload"
      :aria-busy="createPending"
      @submit.prevent="submitCreate"
      ><UiField
        label="角色名稱"
        id="character-name"
        v-model="createName"
        maxlength="32"
        required
        placeholder="我的角色"
        :disabled="createPending" />
      <ImageSourceField
        ref="createSource"
        v-model:file="createFile"
        v-model:artwork-id="createArtwork"
        input-id="character-file"
        label="主角色圖片"
        :artworks="ownArtworks"
        :disabled="createPending" /><UiButton
        type="submit"
        variant="primary"
        label="建立主角色"
        icon="add"
        :pending="createPending" /><StatusSlot
        :message="createMessage"
        :notice-key="noticeKeys.create"
        :error="createFailed" /></form
  ></UiDialog>
  <UiDialog
    ref="expressionDialog"
    class="profile-upload-dialog"
    title="新增表情"
    :dismissible="!expressionPending"
    @closed="discardExpression"
    ><p id="emote-target" class="profile-upload-hint">{{
      selected?.owned
        ? `正在為「${selected.name}」新增表情（最多 15 個）。可上傳圖片，或從繪畫圖庫選一張作品。`
        : '先從「我的作品」選擇自己的角色。'
    }}</p
    ><form
      v-show="selected?.owned"
      id="upload-expression"
      ref="expressionForm"
      class="character-upload"
      :aria-busy="expressionPending"
      @submit.prevent="submitExpression"
      ><UiField
        label="表情名稱（最長 20 字）"
        id="expression-name"
        v-model="expressionName"
        maxlength="20"
        required
        placeholder="例如：開心大笑"
        :disabled="expressionPending" />
      <ImageSourceField
        ref="expressionSource"
        v-model:file="expressionFile"
        v-model:artwork-id="expressionArtwork"
        input-id="expression-file"
        label="表情圖片"
        :artworks="ownArtworks"
        :disabled="expressionPending" /><UiButton
        type="submit"
        variant="primary"
        label="新增表情"
        icon="add"
        :pending="expressionPending" /><StatusSlot
        :message="expressionMessage"
        :notice-key="noticeKeys.expression"
        :error="expressionFailed" /></form
  ></UiDialog>
  <UiDialog
    ref="leaveDialog"
    title="角色檔案尚未儲存"
    compact
    @closing="cancelLeave"
    @closed="cancelLeave"
    ><p>要先儲存變更再離開嗎？</p
    ><StatusSlot
      :message="leaveMessage"
      :notice-key="noticeKeys.leave"
      :persistent="leavePending" /><div class="vue-confirm-actions"
      ><UiButton
        label="儲存後離開"
        icon="save"
        :pending="leavePending"
        @click="saveAndLeave" /><UiButton
        label="不儲存離開"
        :disabled="leavePending"
        @click="leave" /><UiButton
        label="繼續編輯"
        :disabled="leavePending"
        @click="leaveDialog?.close()" /></div
  ></UiDialog>
</template>
