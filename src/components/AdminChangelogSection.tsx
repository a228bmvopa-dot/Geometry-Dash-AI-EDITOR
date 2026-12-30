import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Lock,
  Plus,
  Search,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  BUMP_META,
  CHANGELOG_CATEGORY_META,
  INITIAL_CHANGELOG_RELEASES,
  SEMVER_RULES,
  bumpSemver,
  isAdminSessionUnlocked,
  mergeChangelogReleases,
  normalizeCustomReleases,
  openAdminLabWindow,
  requestAdminApiToken,
  setAdminApiToken,
  setAdminSessionUnlocked,
  verifyAdminPasscode,
  type BumpKind,
  type ChangelogCategory,
  type ChangelogRelease,
} from '../utils/changelogLogic';

const STORAGE_KEY_CUSTOM_CHANGELOG = 'dnevnik_dz_custom_changelog_v1';

function loadCustomReleases(): ChangelogRelease[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_CHANGELOG);
    if (!raw) return [];
    return normalizeCustomReleases(JSON.parse(raw));
  } catch {
    return [];
  }
}

export interface AdminChangelogSectionProps {
  compactAuthOnly?: boolean;
  embedded?: boolean;
}

export function AdminChangelogSection({
  compactAuthOnly = false,
  embedded = false,
}: AdminChangelogSectionProps = {}) {
  const [unlocked, setUnlocked] = useState<boolean>(() => isAdminSessionUnlocked());
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [customReleases, setCustomReleases] = useState<ChangelogRelease[]>(loadCustomReleases);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [addFormOpen, setAddFormOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVersion, setSelectedVersion] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<'all' | ChangelogCategory>('all');

  // New entry form state
  const [targetMode, setTargetMode] = useState<'new_version' | 'existing'>('new_version');
  const [bumpKind, setBumpKind] = useState<BumpKind>('patch');
  const [existingTargetVersion, setExistingTargetVersion] = useState<string>('');
  const [entryCategory, setEntryCategory] = useState<ChangelogCategory>('fixed');
  const [entryTitle, setEntryTitle] = useState('');
  const [entryDescription, setEntryDescription] = useState('');
  const [releaseSummary, setReleaseSummary] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_CHANGELOG, JSON.stringify(customReleases));
    } catch {
      // ignore storage quota errors
    }
  }, [customReleases]);

  const allReleases = useMemo(
    () => mergeChangelogReleases(INITIAL_CHANGELOG_RELEASES, customReleases),
    [customReleases]
  );

  const latestVersion = allReleases[0]?.version ?? '1.5.0';
  const totalChanges = useMemo(
    () => allReleases.reduce((sum, rel) => sum + rel.entries.length, 0),
    [allReleases]
  );

  useEffect(() => {
    if (!existingTargetVersion && latestVersion) {
      setExistingTargetVersion(latestVersion);
    }
  }, [existingTargetVersion, latestVersion]);

  const filteredReleases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allReleases
      .filter((rel) => selectedVersion === 'all' || rel.version === selectedVersion)
      .map((rel) => {
        const entries = rel.entries.filter((entry) => {
          if (selectedCategory !== 'all' && entry.category !== selectedCategory) return false;
          if (!q) return true;
          return (
            entry.title.toLowerCase().includes(q) ||
            entry.description.toLowerCase().includes(q) ||
            rel.version.toLowerCase().includes(q) ||
            rel.summary.toLowerCase().includes(q)
          );
        });
        return { ...rel, entries };
      })
      .filter((rel) => rel.entries.length > 0);
  }, [allReleases, searchQuery, selectedVersion, selectedCategory]);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setVerifying(true);
    try {
      const ok = await verifyAdminPasscode(passcode);
      if (!ok) {
        setAuthError('Неверный пароль администратора.');
        return;
      }
      setUnlocked(true);
      const submittedPasscode = passcode;
      setPasscode('');
      setAdminSessionUnlocked(true);
      void requestAdminApiToken(submittedPasscode);
    } finally {
      setVerifying(false);
    }
  };

  const handleLock = () => {
    setUnlocked(false);
    setPasscode('');
    setAuthError(null);
    setAddFormOpen(false);
    setAdminApiToken(null);
    setAdminSessionUnlocked(false);
  };

  const handleAddEntry = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const title = entryTitle.trim();
    const description = entryDescription.trim();
    if (!title) {
      setFormError('Укажите краткое название изменения.');
      return;
    }
    if (!description) {
      setFormError('Добавьте описание изменения.');
      return;
    }

    const version =
      targetMode === 'new_version'
        ? bumpSemver(latestVersion, bumpKind)
        : existingTargetVersion || latestVersion;
    const today = new Date().toISOString().slice(0, 10);
    const newEntry = {
      id: `${version}-${Date.now()}`,
      number: 1,
      title,
      description,
      category: entryCategory,
      isCustom: true,
    };

    setCustomReleases((prev) => {
      const idx = prev.findIndex((r) => r.version === version);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          summary: releaseSummary.trim() || next[idx].summary,
          entries: [...next[idx].entries, newEntry],
        };
        return next;
      }
      return [
        ...prev,
        {
          version,
          date: today,
          bump: targetMode === 'new_version' ? bumpKind : 'patch',
          summary: releaseSummary.trim(),
          entries: [newEntry],
          isCustom: true,
        },
      ];
    });

    setEntryTitle('');
    setEntryDescription('');
    setReleaseSummary('');
    setSelectedVersion('all');
    setAddFormOpen(false);
  };

  const handleDeleteCustomEntry = (version: string, entryId: string) => {
    setCustomReleases((prev) =>
      prev
        .map((rel) =>
          rel.version === version
            ? { ...rel, entries: rel.entries.filter((e) => e.id !== entryId) }
            : rel
        )
        .filter((rel) => rel.entries.length > 0)
    );
  };

  if (!unlocked && !embedded) {
    return (
      <section
        aria-label="Доступ к тестовому окну"
        data-testid="admin-changelog-locked"
        className="rounded-2xl bg-white p-4 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Тестовое окно
            </h3>
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-sm font-semibold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
              v{latestVersion}
            </span>
          </div>

          <form onSubmit={(e) => void handleUnlock(e)} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <input
              type="password"
              value={passcode}
              onChange={(e) => {
                setPasscode(e.target.value);
                if (authError) setAuthError(null);
              }}
              placeholder="Пароль"
              autoComplete="off"
              aria-label="Пароль администратора"
              data-testid="admin-changelog-password-input"
              className="h-9 w-full rounded-xl bg-slate-100 px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none sm:w-44 dark:bg-slate-950 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={verifying || !passcode.trim()}
              data-testid="admin-changelog-unlock-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Unlock className="h-4 w-4" aria-hidden="true" />
              <span>Войти</span>
            </button>
          </form>
        </div>

        {authError && (
          <p
            role="alert"
            data-testid="admin-changelog-error"
            className="mt-2.5 text-sm font-medium text-red-600 dark:text-red-400"
          >
            {authError}
          </p>
        )}
      </section>
    );
  }

  if (compactAuthOnly) {
    return (
      <section
        aria-label="Тестовое окно"
        data-testid="admin-changelog-panel"
        className="rounded-2xl bg-white p-4 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-emerald-700 dark:bg-slate-800 dark:text-emerald-400">
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Тестовое окно
            </h3>
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-sm font-semibold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
              v{latestVersion}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openAdminLabWindow()}
              data-testid="admin-changelog-open-lab-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
              <span>Открыть</span>
            </button>

            <button
              type="button"
              onClick={handleLock}
              data-testid="admin-changelog-lock-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>Заблокировать</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Журнал изменений"
      data-testid="admin-changelog-panel"
 className="space-y-4 rounded-2xl bg-white p-5 dark:bg-slate-900"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Журнал изменений
            </h3>
            <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              v{latestVersion}
            </span>
            <span className="rounded-md bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Версий: {allReleases.length} · Изменений: {totalChanges}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Все правки разложены по версиям согласно стандарту Semantic Versioning 2.0.0.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openAdminLabWindow()}
            data-testid="admin-changelog-open-lab-btn"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Тестовое окно</span>
          </button>

          <button
            type="button"
            onClick={() => setRulesOpen((v) => !v)}
            data-testid="admin-changelog-rules-toggle"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-50 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Правила версий</span>
            {rulesOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setAddFormOpen((v) => !v)}
            data-testid="admin-changelog-add-toggle"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Добавить изменение</span>
          </button>

          <button
            type="button"
            onClick={handleLock}
            data-testid="admin-changelog-lock-btn"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Заблокировать</span>
          </button>
        </div>
      </div>

      {/* Versioning Rules (SemVer 2.0.0) */}
      {rulesOpen && (
        <div
          data-testid="admin-changelog-rules"
          className="space-y-3 rounded-xl bg-slate-50/70 p-4 dark:bg-slate-950/50"
        >
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Когда обновлять версию (Semantic Versioning 2.0.0)
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Формат <span className="font-mono font-semibold">MAJOR.MINOR.PATCH</span>. Если в одном обновлении сразу несколько типов правок — повышается старший разряд, а младшие сбрасываются в 0.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {SEMVER_RULES.map((rule) => (
              <div
                key={rule.kind}
 className="rounded-xl bg-white p-3 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                    {rule.kind}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {rule.example}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                  {rule.when}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {rule.examples}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add entry / new release form */}
      {addFormOpen && (
        <form
          onSubmit={handleAddEntry}
          data-testid="admin-changelog-add-form"
          className="space-y-3 rounded-xl bg-blue-50/40 p-4 dark:bg-blue-950/20"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTargetMode('new_version')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                targetMode === 'new_version'
                  ? 'bg-blue-700 text-white dark:bg-blue-600'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              Новая версия
            </button>
            <button
              type="button"
              onClick={() => setTargetMode('existing')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                targetMode === 'existing'
                  ? 'bg-blue-700 text-white dark:bg-blue-600'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              Добавить в существующую
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {targetMode === 'new_version' ? (
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Тип повышения версии
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(['patch', 'minor', 'major'] as BumpKind[]).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setBumpKind(kind)}
                      className={`rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
                        bumpKind === kind
                          ? 'bg-blue-700 text-white dark:bg-blue-600'
                          : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      {kind.toUpperCase()} ({bumpSemver(latestVersion, kind)})
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Версия
                </label>
                <select
                  value={existingTargetVersion}
                  onChange={(e) => setExistingTargetVersion(e.target.value)}
                  className="h-9 w-full rounded-lg bg-slate-100 px-2.5 font-mono text-xs text-slate-900 dark:bg-slate-800/80 dark:text-slate-100"
                >
                  {allReleases.map((rel) => (
                    <option key={rel.version} value={rel.version}>
                      v{rel.version} ({rel.date})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Категория
              </label>
              <select
                value={entryCategory}
                onChange={(e) => setEntryCategory(e.target.value as ChangelogCategory)}
                className="h-9 w-full rounded-lg bg-slate-100 px-2.5 text-xs text-slate-900 dark:bg-slate-800/80 dark:text-slate-100"
              >
                {(Object.keys(CHANGELOG_CATEGORY_META) as ChangelogCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CHANGELOG_CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <input
            type="text"
            value={entryTitle}
            onChange={(e) => setEntryTitle(e.target.value)}
            placeholder="Краткое название изменения"
            data-testid="admin-changelog-title-input"
            className="h-9 w-full rounded-lg bg-slate-100 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
          />

          <textarea
            rows={2}
            value={entryDescription}
            onChange={(e) => setEntryDescription(e.target.value)}
            placeholder="Подробное описание изменения"
            data-testid="admin-changelog-desc-input"
            className="w-full rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
          />

          {targetMode === 'new_version' && (
            <input
              type="text"
              value={releaseSummary}
              onChange={(e) => setReleaseSummary(e.target.value)}
              placeholder="Краткая сводка релиза (необязательно)"
              className="h-9 w-full rounded-lg bg-slate-100 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
            />
          )}

          {formError && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">{formError}</p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddFormOpen(false)}
              className="h-8 rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Отмена
            </button>
            <button
              type="submit"
              data-testid="admin-changelog-save-btn"
              className="h-8 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Сохранить запись
            </button>
          </div>
        </form>
      )}

      {/* Search & filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск по версиям и изменениям..."
            className="h-8 w-full rounded-lg bg-slate-50 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
          />
        </div>

        <select
          value={selectedVersion}
          onChange={(e) => setSelectedVersion(e.target.value)}
          aria-label="Фильтр по версии"
          className="h-8 rounded-lg bg-slate-50 px-2.5 font-mono text-xs text-slate-800 dark:bg-slate-800/80 dark:text-slate-200"
        >
          <option value="all">Все версии</option>
          {allReleases.map((rel) => (
            <option key={rel.version} value={rel.version}>
              v{rel.version}
            </option>
          ))}
        </select>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value as 'all' | ChangelogCategory)}
          aria-label="Фильтр по категории"
          className="h-8 rounded-lg bg-slate-50 px-2.5 text-xs text-slate-800 dark:bg-slate-800/80 dark:text-slate-200"
        >
          <option value="all">Все типы</option>
          {(Object.keys(CHANGELOG_CATEGORY_META) as ChangelogCategory[]).map((cat) => (
            <option key={cat} value={cat}>
              {CHANGELOG_CATEGORY_META[cat].label}
            </option>
          ))}
        </select>
      </div>

      {/* Version cards */}
      <div className="space-y-3">
        {filteredReleases.length === 0 ? (
          <div className="rounded-xl px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            По выбранному фильтру записей не найдено.
          </div>
        ) : (
          filteredReleases.map((release) => {
            const bump = BUMP_META[release.bump];
            return (
              <div
                key={release.version}
                data-testid={`changelog-release-${release.version}`}
                className="rounded-xl bg-slate-50/50 p-4 dark:bg-slate-950/40"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                      v{release.version}
                    </span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${bump.badgeClass}`}
                    >
                      {bump.label}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {release.date}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Пунктов: {release.entries.length}
                  </span>
                </div>

                {release.summary && (
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {release.summary}
                  </p>
                )}

                <ol className="mt-3 space-y-2">
                  {release.entries.map((entry) => {
                    const cat = CHANGELOG_CATEGORY_META[entry.category];
                    return (
                      <li
                        key={entry.id}
                        className="flex items-start gap-2.5 rounded-lg bg-white px-3 py-2.5 dark:bg-slate-900"
                      >
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {entry.number}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {entry.title}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none ${cat.badgeClass}`}
                            >
                              {cat.label}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                            {entry.description}
                          </p>
                        </div>
                        {entry.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomEntry(release.version, entry.id)}
                            aria-label={`Удалить запись ${entry.title}`}
                            className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
