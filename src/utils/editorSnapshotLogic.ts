import type { LayoutConfigMap } from '../types/schedule';
import type { SidebarLayoutConfig } from './sidebarLayoutLogic';
import type { VisualLayoutByTab } from './visualEditorLogic';

export type EditorChangeKind = 'text' | 'hide' | 'color' | 'resize' | 'move' | 'order' | 'create';

export interface CustomPageBlock {
  id: string;
  tab: string;
  title: string;
  items: string[];
  minHeight?: number;
  hidden?: boolean;
  createdAt: string;
}

export interface EditorChangeCard {
  code: string;
  id: string;
  tab: string;
  key: string;
  label: string;
  kind: EditorChangeKind;
  kindLabel: string;
  summary: string;
  before?: string;
  after?: string;
}

export interface HiddenElementEntry {
  tab: string;
  key: string;
  label: string;
}

const KIND_LABELS: Record<EditorChangeKind, string> = {
  text: 'Текст',
  hide: 'Скрыт',
  color: 'Цвет',
  resize: 'Размер',
  move: 'Позиция',
  order: 'Порядок',
  create: 'Создан',
};

function shortText(raw: string | undefined, max = 38): string {
  const clean = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '—';
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function listHiddenVisualElements(
  layoutByTab: VisualLayoutByTab
): HiddenElementEntry[] {
  const out: HiddenElementEntry[] = [];
  for (const [tab, map] of Object.entries(layoutByTab)) {
    for (const [key, transform] of Object.entries(map)) {
      if (transform.hidden) {
        out.push({
          tab,
          key,
          label: shortText(transform.elementLabel || transform.originalText || key, 48),
        });
      }
    }
  }
  return out;
}

export interface BuildEditorCardsInput {
  layoutByTab: VisualLayoutByTab;
  customTabLabels: Record<string, string>;
  defaultTabLabels: Record<string, string>;
  sidebarLayout: SidebarLayoutConfig;
  defaultSidebarLayout: SidebarLayoutConfig;
  tabBlockLayouts?: Partial<LayoutConfigMap>;
  blockLabelsByTab?: Record<string, Record<string, string>>;
  tabDisplayNames?: Record<string, string>;
  customBlocks?: CustomPageBlock[];
}

export function buildEditorChangeCards(input: BuildEditorCardsInput): EditorChangeCard[] {
  const raw: Array<Omit<EditorChangeCard, 'code'>> = [];

  const getTabTitle = (tabId: string) =>
    input.tabDisplayNames?.[tabId] ||
    input.customTabLabels[tabId] ||
    input.defaultTabLabels[tabId] ||
    tabId;

  // 1. Visual element edits (text, hide, colors, resize, move)
  for (const [tab, map] of Object.entries(input.layoutByTab)) {
    const tabTitle = getTabTitle(tab);
    for (const [key, t] of Object.entries(map)) {
      const baseLabel = shortText(t.elementLabel || t.originalText || key, 32);

      if (t.hidden) {
        raw.push({
          id: `el-hide:${tab}:${key}`,
          tab: tabTitle,
          key,
          label: baseLabel,
          kind: 'hide',
          kindLabel: KIND_LABELS.hide,
          summary: 'виден → скрыт',
          before: t.originalText || baseLabel,
          after: '(скрыт)',
        });
      }

      if (t.textOverride !== undefined && !t.hidden) {
        raw.push({
          id: `el-text:${tab}:${key}`,
          tab: tabTitle,
          key,
          label: baseLabel,
          kind: 'text',
          kindLabel: KIND_LABELS.text,
          summary: `«${shortText(t.originalText, 24)}» → «${shortText(t.textOverride, 24)}»`,
          before: t.originalText ?? '',
          after: t.textOverride,
        });
      }

      if (t.backgroundColor || t.textColor) {
        const parts: string[] = [];
        if (t.backgroundColor) parts.push(`фон ${t.backgroundColor}`);
        if (t.textColor) parts.push(`текст ${t.textColor}`);
        raw.push({
          id: `el-color:${tab}:${key}`,
          tab: tabTitle,
          key,
          label: baseLabel,
          kind: 'color',
          kindLabel: KIND_LABELS.color,
          summary: parts.join(', '),
          before: 'по теме',
          after: parts.join(', '),
        });
      }

      if (
        t.width !== undefined ||
        t.height !== undefined ||
        (t.fontScale !== undefined && t.fontScale !== 1)
      ) {
        const parts: string[] = [];
        if (t.width !== undefined || t.height !== undefined) {
          parts.push(`${t.width ?? 'авто'}×${t.height ?? 'авто'} px`);
        }
        if (t.fontScale !== undefined && t.fontScale !== 1) {
          parts.push(`шрифт ${Math.round(t.fontScale * 100)}%`);
        }
        raw.push({
          id: `el-resize:${tab}:${key}`,
          tab: tabTitle,
          key,
          label: baseLabel,
          kind: 'resize',
          kindLabel: KIND_LABELS.resize,
          summary: parts.join(' · '),
          before: 'авто',
          after: parts.join(' · '),
        });
      }

      if (t.dx !== 0 || t.dy !== 0) {
        const delta = `X: ${t.dx >= 0 ? '+' : ''}${t.dx}, Y: ${t.dy >= 0 ? '+' : ''}${t.dy}`;
        raw.push({
          id: `el-move:${tab}:${key}`,
          tab: tabTitle,
          key,
          label: baseLabel,
          kind: 'move',
          kindLabel: KIND_LABELS.move,
          summary: delta,
          before: 'X: 0, Y: 0',
          after: delta,
        });
      }
    }
  }

  // 2. Renamed tabs
  for (const [tabId, customTitle] of Object.entries(input.customTabLabels)) {
    const clean = customTitle.trim();
    const def = input.defaultTabLabels[tabId] || tabId;
    if (clean && clean !== def) {
      raw.push({
        id: `tab-label:${tabId}`,
        tab: 'Боковое меню',
        key: tabId,
        label: `Вкладка «${shortText(def, 22)}»`,
        kind: 'text',
        kindLabel: KIND_LABELS.text,
        summary: `«${shortText(def, 20)}» → «${shortText(clean, 20)}»`,
        before: def,
        after: clean,
      });
    }
  }

  // 3. Sidebar hidden sections/nav/summary
  for (const sec of input.sidebarLayout.hiddenSections) {
    raw.push({
      id: `sb-hide-sec:${sec}`,
      tab: 'Боковое меню',
      key: sec,
      label: sec === 'nav' ? 'Навигация' : 'Сводка',
      kind: 'hide',
      kindLabel: KIND_LABELS.hide,
      summary: 'виден → скрыт',
      before: 'виден',
      after: '(скрыт)',
    });
  }
  for (const navId of input.sidebarLayout.hiddenNav) {
    const navLabel = input.defaultTabLabels[navId] || navId;
    raw.push({
      id: `sb-hide-nav:${navId}`,
      tab: 'Боковое меню',
      key: navId,
      label: `Пункт «${shortText(navLabel, 22)}»`,
      kind: 'hide',
      kindLabel: KIND_LABELS.hide,
      summary: 'виден → скрыт',
      before: 'виден',
      after: '(скрыт)',
    });
  }
  for (const sumId of input.sidebarLayout.hiddenSummary) {
    raw.push({
      id: `sb-hide-sum:${sumId}`,
      tab: 'Боковое меню',
      key: sumId,
      label: `Сводка: ${sumId}`,
      kind: 'hide',
      kindLabel: KIND_LABELS.hide,
      summary: 'виден → скрыт',
      before: 'виден',
      after: '(скрыт)',
    });
  }

  // 4. Sidebar order changes
  const navOrderChanged =
    input.sidebarLayout.navOrder.join('|') !== input.defaultSidebarLayout.navOrder.join('|');
  if (navOrderChanged) {
    raw.push({
      id: 'sb-order:nav',
      tab: 'Боковое меню',
      key: 'navOrder',
      label: 'Порядок вкладок',
      kind: 'order',
      kindLabel: KIND_LABELS.order,
      summary: input.sidebarLayout.navOrder
        .map((id) => input.customTabLabels[id] || input.defaultTabLabels[id] || id)
        .join(' → '),
      before: input.defaultSidebarLayout.navOrder.join(' → '),
      after: input.sidebarLayout.navOrder.join(' → '),
    });
  }

  // 5. Hidden/reordered page blocks
  if (input.tabBlockLayouts) {
    for (const [tabId, layout] of Object.entries(input.tabBlockLayouts)) {
      const tabTitle = getTabTitle(tabId);
      for (const blockId of layout.hidden ?? []) {
        const blockLabel = input.blockLabelsByTab?.[tabId]?.[blockId] || blockId;
        raw.push({
          id: `block-hide:${tabId}:${blockId}`,
          tab: tabTitle,
          key: blockId,
          label: `Блок «${shortText(blockLabel, 24)}»`,
          kind: 'hide',
          kindLabel: KIND_LABELS.hide,
          summary: 'виден → скрыт',
          before: 'виден',
          after: '(скрыт)',
        });
      }
    }
  }

  // 6. Custom user-created blocks
  if (input.customBlocks) {
    for (const blk of input.customBlocks) {
      const tabTitle = getTabTitle(blk.tab);
      raw.push({
        id: `custom-block:${blk.id}`,
        tab: tabTitle,
        key: blk.id,
        label: `Новый блок «${shortText(blk.title, 24)}»`,
        kind: blk.hidden ? 'hide' : 'create',
        kindLabel: blk.hidden ? KIND_LABELS.hide : KIND_LABELS.create,
        summary: blk.hidden
          ? 'создан → скрыт'
          : `элементов: ${blk.items.length}${blk.minHeight ? ` · мин. ${blk.minHeight} px` : ''}`,
        before: blk.hidden ? 'виден' : 'нет',
        after: blk.hidden ? '(скрыт)' : blk.title,
      });
    }
  }

  return raw.map((item, idx) => ({
    ...item,
    code: `K${idx + 1}`,
  }));
}

export function computeEditorCardSignature(card: EditorChangeCard): string {
  return [card.id, card.kind, card.summary, card.before ?? '', card.after ?? ''].join('|');
}

export interface EditorSnapshotPayload {
  appVersion: string;
  savedAtIso: string;
  cards: EditorChangeCard[];
  cardNotes: Record<string, string>;
  generalWishes: string;
}

export function formatEditorSnapshotMarkdown(payload: EditorSnapshotPayload): string {
  const lines: string[] = [
    '# AI_EDITOR_CHANGES — Правки редактора и пожелания',
    '',
    `- **Версия приложения:** \`v${payload.appVersion.replace(/^v/i, '')}\``,
    `- **Сохранено:** \`${payload.savedAtIso}\``,
    `- **Всего карточек изменений:** ${payload.cards.length}`,
    '',
    '## Обязательные правила проекта (не забывать)',
    'Перед внесением правок по этому файлу обязательно прочитай `PROJECT_RULES.md`, `AI_MEMORY.md`, `AI_TASKS.md` и `AI_DIFF_LOG.md`:',
    '- Начинай ответ с перефразирования запроса в порядке пользователя (отсебятина в скобках).',
    '- Не меняй файлы без команды `/start` (или `Приступай к работе #`) и закрытых интерактивных вопросов.',
    '- Одна современная гарнитура (`Plus Jakarta Sans`, без `Arial`/`Times New Roman`) и строго 3 размера шрифта (`14 / 16 / 20 px`).',
    '- Без поясняющей воды, без рамок и линий, без видимых полос прокрутки, единый зазор `12 px`, проверка на ПК (`1440×900`) и телефоне (`390×844`).',
    '- После правок обнови версию (`SemVer`), `AI_MEMORY.md`, `AI_DIFF_LOG.md`, удали готовые задачи из `AI_TASKS.md` и пересобери APK/EXE.',
    '',
    '## Карточки изменений и заметки под каждой',
  ];

  for (const card of payload.cards) {
    const note = (payload.cardNotes[card.id] ?? '').trim();
    lines.push('');
    lines.push(`### ${card.code} · ${card.label}`);
    lines.push(`- Вкладка: ${card.tab}`);
    lines.push(`- Тип: ${card.kindLabel}`);
    lines.push(`- Изменение: ${card.summary}`);
    if (card.before !== undefined || card.after !== undefined) {
      lines.push(`- Было: ${shortText(card.before, 200)}`);
      lines.push(`- Стало: ${shortText(card.after, 200)}`);
    }
    lines.push(`- Заметка под карточкой: ${note || '—'}`);
  }

  lines.push('');
  lines.push('## Общие пожелания');
  lines.push(payload.generalWishes.trim() || '—');
  lines.push('');
  lines.push('## Структурированные данные (JSON)');
  lines.push('```json');
  lines.push(
    JSON.stringify(
      {
        appVersion: payload.appVersion,
        savedAtIso: payload.savedAtIso,
        generalWishes: payload.generalWishes.trim(),
        cards: payload.cards.map((card) => ({
          ...card,
          note: (payload.cardNotes[card.id] ?? '').trim(),
        })),
      },
      null,
      2
    )
  );
  lines.push('```');
  lines.push('');

  return lines.join('\n');
}

export function buildEditorPromptPointer(cardCount: number): string {
  return [
    `Прочитай файл AI_EDITOR_CHANGES.md (там ${cardCount} карточек изменений K1–K${cardCount} с заметками под каждой и моими общими пожеланиями).`,
    'Обязательно соблюдай PROJECT_RULES.md и AI_MEMORY.md (единый шрифт, 3 размера 14/16/20 px, без поясняющей воды, без рамок, шаг 12 px, проверка ПК и телефона).',
    'Сначала напиши, как понял задачу по кодам карточек (K1, K2...).',
  ].join(' ');
}
