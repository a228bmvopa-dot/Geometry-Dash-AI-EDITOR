import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Loader2,
  RefreshCw,
  Server,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  CUSTOM_AI_ICON_PRESETS,
  DEFAULT_CUSTOM_AI_SETTINGS,
  LOCAL_AI_SERVICES,
  LOCAL_AI_SERVICE_MAP,
  MAX_CONTEXT_FILE_CHARS,
  classifyFolderFiles,
  isAllowedLocalAiBaseUrl,
  makeCustomAiId,
  normalizeLocalAiBaseUrl,
  type CustomAiContextFile,
  type CustomAiEntry,
  type CustomAiIconPresetId,
  type FolderClassificationResult,
  type LocalAiServiceId,
} from '../utils/customAi';
import {
  fetchLocalAiHardwareInfo,
  isDesktopApp,
  pickLocalAiFolderDesktop,
  probeLocalAiEndpoint,
  type LocalAiHardwareInfo,
} from '../utils/desktopBridge';
import { CustomAiIcon, LocalServiceIcon } from './CustomAiIcon';

interface AddCustomAiModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (entry: CustomAiEntry) => void;
}

type WizardStep = 'choose' | 'local_folder' | 'service_select' | 'service_config';

export async function cropImageFileToDataUrl(file: File): Promise<string | null> {
  if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) return null;
  if (file.size > 5 * 1024 * 1024) return null;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(null);
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - side) / 2);
        const sy = Math.max(0, (img.height - side) / 2);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        try {
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function AddCustomAiModal({ isOpen, onClose, onSave }: AddCustomAiModalProps) {
  const desktop = isDesktopApp();
  const [step, setStep] = useState<WizardStep>('choose');
  const [selectedService, setSelectedService] = useState<LocalAiServiceId>('ollama');

  // Common identity & icon state
  const [name, setName] = useState('');
  const [iconType, setIconType] = useState<'preset' | 'image'>('preset');
  const [iconPreset, setIconPreset] = useState<CustomAiIconPresetId>('brain');
  const [iconImageDataUrl, setIconImageDataUrl] = useState<string | undefined>(undefined);
  const [iconError, setIconError] = useState('');
  const iconInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  // Local folder state
  const [hardware, setHardware] = useState<LocalAiHardwareInfo | null>(null);
  const [folderPath, setFolderPath] = useState('');
  const [folderScan, setFolderScan] = useState<FolderClassificationResult | null>(null);
  const [contextFiles, setContextFiles] = useState<CustomAiContextFile[]>([]);
  const [localEndpointUrl, setLocalEndpointUrl] = useState('http://localhost:11434');
  const [localModelName, setLocalModelName] = useState('');
  const [pickingFolder, setPickingFolder] = useState(false);

  // Service connection state
  const [serviceUrl, setServiceUrl] = useState('http://localhost:11434');
  const [probing, setProbing] = useState(false);
  const [probeStatus, setProbeStatus] = useState<'idle' | 'ok' | 'error'>('idle');
  const [probeError, setProbeError] = useState('');
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [chosenModel, setChosenModel] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setStep('choose');
    setName('');
    setIconType('preset');
    setIconPreset('brain');
    setIconImageDataUrl(undefined);
    setIconError('');
    setFolderPath('');
    setFolderScan(null);
    setContextFiles([]);
    setLocalEndpointUrl('http://localhost:11434');
    setLocalModelName('');
    setProbeStatus('idle');
    setProbeError('');
    setAvailableModels([]);
    setChosenModel('');
    setFormError('');

    if (desktop) {
      void fetchLocalAiHardwareInfo().then((info) => {
        if (info) setHardware(info);
      });
    }
  }, [isOpen, desktop]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleUploadIcon = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIconError('');
    const dataUrl = await cropImageFileToDataUrl(file);
    if (!dataUrl) {
      setIconError('Поддерживаются PNG, JPG, WebP или GIF до 5 МБ.');
      return;
    }
    setIconImageDataUrl(dataUrl);
    setIconType('image');
  };

  const handlePickFolderDesktop = async () => {
    setPickingFolder(true);
    setFormError('');
    try {
      const res = await pickLocalAiFolderDesktop();
      if (!res || res.canceled) return;
      if (!res.ok) {
        setFormError(res.error || 'Не удалось прочитать папку.');
        return;
      }
      const files = res.fileNames ?? [];
      const scan = classifyFolderFiles(files);
      setFolderPath(res.folderPath || res.folderName || '');
      setFolderScan(scan);
      setContextFiles(res.contextFiles ?? []);
      if (!name.trim() && res.folderName) {
        setName(res.folderName.slice(0, 48));
      }
      if (scan.recommendedEngine === 'llamacpp') {
        setLocalEndpointUrl('http://localhost:8080');
      } else {
        setLocalEndpointUrl('http://localhost:11434');
      }
    } finally {
      setPickingFolder(false);
    }
  };

  const handlePickFolderWeb = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    setPickingFolder(true);
    setFormError('');
    try {
      const relNames = files.map((f) => {
        const webkitPath = (f as File & { webkitRelativePath?: string }).webkitRelativePath;
        return webkitPath || f.name;
      });
      const rootFolder = relNames[0]?.split('/')[0] || 'Локальная модель';
      const scan = classifyFolderFiles(relNames);
      const readContexts: CustomAiContextFile[] = [];
      for (const f of files) {
        if (readContexts.length >= 8) break;
        const lower = f.name.toLowerCase();
        const isText =
          lower === 'modelfile' ||
          lower.startsWith('modelfile.') ||
          lower === 'config.json' ||
          lower === 'requirements.txt' ||
          /\.(md|txt|prompt|system)$/i.test(lower);
        if (!isText || f.size > 256 * 1024) continue;
        try {
          const text = await f.text();
          readContexts.push({
            name: f.name,
            size: f.size,
            excerpt: text.slice(0, MAX_CONTEXT_FILE_CHARS),
          });
        } catch {
          // skip unreadable file
        }
      }
      setFolderPath(rootFolder);
      setFolderScan(scan);
      setContextFiles(readContexts);
      if (!name.trim()) {
        setName(rootFolder.slice(0, 48));
      }
      if (scan.recommendedEngine === 'llamacpp') {
        setLocalEndpointUrl('http://localhost:8080');
      } else {
        setLocalEndpointUrl('http://localhost:11434');
      }
    } finally {
      setPickingFolder(false);
    }
  };

  const handleChooseService = (serviceId: LocalAiServiceId) => {
    const meta = LOCAL_AI_SERVICE_MAP[serviceId];
    setSelectedService(serviceId);
    setServiceUrl(meta.defaultBaseUrl);
    setName(meta.name);
    setAvailableModels([]);
    setChosenModel('');
    setProbeStatus('idle');
    setProbeError('');
    setFormError('');
    setStep('service_config');
  };

  const handleProbeService = async () => {
    const clean = normalizeLocalAiBaseUrl(serviceUrl);
    if (!clean) {
      setProbeStatus('error');
      setProbeError('Укажите локальный адрес (localhost, 127.0.0.1 или IP в домашней сети).');
      return;
    }
    setProbing(true);
    setProbeStatus('idle');
    setProbeError('');
    try {
      const meta = LOCAL_AI_SERVICE_MAP[selectedService];
      const res = await probeLocalAiEndpoint(clean, meta.protocol);
      if (res.ok) {
        setProbeStatus('ok');
        setAvailableModels(res.models);
        if (res.models.length > 0 && !res.models.includes(chosenModel)) {
          setChosenModel(res.models[0]);
        }
      } else {
        setProbeStatus('error');
        setProbeError(res.error || 'Не удалось подключиться.');
      }
    } finally {
      setProbing(false);
    }
  };

  const handleSaveLocalFolder = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Укажите название вашей нейросети.');
      return;
    }
    const cleanUrl = normalizeLocalAiBaseUrl(localEndpointUrl) || 'http://localhost:11434';
    const entry: CustomAiEntry = {
      id: makeCustomAiId(),
      name: trimmedName.slice(0, 48),
      kind: 'local_folder',
      serviceId: folderScan?.recommendedEngine === 'llamacpp' ? 'llamacpp' : 'ollama',
      baseUrl: cleanUrl,
      model: localModelName.trim(),
      folderPath: folderPath || undefined,
      detectedModelFiles: folderScan?.modelFiles,
      detectedScripts: folderScan?.scriptFiles,
      recommendedEngine: folderScan?.recommendedEngine,
      contextFiles,
      iconType,
      iconPreset,
      iconImageDataUrl: iconType === 'image' ? iconImageDataUrl : undefined,
      settings: { ...DEFAULT_CUSTOM_AI_SETTINGS },
      createdAt: new Date().toISOString(),
    };
    onSave(entry);
    onClose();
  };

  const handleSaveService = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Укажите название нейросети.');
      return;
    }
    if (!isAllowedLocalAiBaseUrl(serviceUrl)) {
      setFormError('Укажите локальный адрес (localhost, 127.0.0.1 или IP в локальной сети).');
      return;
    }
    const cleanUrl = normalizeLocalAiBaseUrl(serviceUrl) as string;
    const entry: CustomAiEntry = {
      id: makeCustomAiId(),
      name: trimmedName.slice(0, 48),
      kind: 'service',
      serviceId: selectedService,
      baseUrl: cleanUrl,
      model: chosenModel.trim(),
      iconType,
      iconPreset,
      iconImageDataUrl: iconType === 'image' ? iconImageDataUrl : undefined,
      settings: { ...DEFAULT_CUSTOM_AI_SETTINGS },
      createdAt: new Date().toISOString(),
    };
    onSave(entry);
    onClose();
  };

  const renderIconPicker = () => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Иконка нейросети
        </span>
        <button
          type="button"
          onClick={() => iconInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Upload className="h-3 w-3" />
          <span>Загрузить свою</span>
        </button>
        <input
          ref={iconInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={handleUploadIcon}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {CUSTOM_AI_ICON_PRESETS.map((preset) => {
          const active = iconType === 'preset' && iconPreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setIconType('preset');
                setIconPreset(preset.id);
              }}
              aria-label={`Иконка ${preset.label}`}
              title={preset.label}
              className={`rounded-xl p-0.5 transition-all ${
                active
                  ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-slate-900'
                  : 'opacity-80 hover:opacity-100'
              }`}
            >
              <CustomAiIcon iconType="preset" iconPreset={preset.id} size="lg" />
            </button>
          );
        })}
        {iconImageDataUrl && (
          <button
            type="button"
            onClick={() => setIconType('image')}
            aria-label="Загруженная иконка"
            title="Загруженная иконка"
            className={`rounded-xl p-0.5 transition-all ${
              iconType === 'image'
                ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 bg-slate-100/80 dark:bg-slate-800/70'
                : 'opacity-80 hover:opacity-100'
            }`}
          >
            <CustomAiIcon
              iconType="image"
              iconImageDataUrl={iconImageDataUrl}
              name={name || 'Своя иконка'}
              size="lg"
            />
          </button>
        )}
      </div>
      {iconError && <p className="text-[11px] text-rose-600 dark:text-rose-400">{iconError}</p>}
    </div>
  );

  const stepTitle: Record<WizardStep, string> = {
    choose: 'Добавить свою нейросеть',
    local_folder: 'Своя нейросеть из папки',
    service_select: 'Выберите локальный сервис',
    service_config: `Подключение: ${LOCAL_AI_SERVICE_MAP[selectedService].name}`,
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          key="add-custom-ai-modal"
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/55"
            aria-hidden="true"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={stepTitle[step]}
            data-testid="add-custom-ai-modal"
            data-motion="true"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
          >
            <header className="flex items-center justify-between gap-2 px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-2">
                {step !== 'choose' && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormError('');
                      setStep(step === 'service_config' ? 'service_select' : 'choose');
                    }}
                    aria-label="Назад"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                )}
                <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                  {stepTitle[step]}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть окно"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              <AnimatePresence mode="wait">
                {step === 'choose' && (
                  <motion.div
                    key="step-choose"
                    data-motion="true"
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-4"
                  >
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      Выберите, как подключить нейросеть: загрузить свою папку с моделью/агентом на устройстве или подключиться к локальному сервису, работающему на видеокарте и ОЗУ.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        data-testid="custom-ai-choice-folder"
                        onClick={() => setStep('local_folder')}
                        className="group flex flex-col items-start gap-3 rounded-2xl bg-slate-50/70 p-4 text-left transition-all hover:bg-blue-50/50 dark:bg-slate-800/50 dark:hover:bg-blue-950/30"
                      >
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-sm">
                          <FolderOpen className="h-5 w-5" />
                        </span>
                        <div className="space-y-1">
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            Своя нейросеть
                          </div>
                          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                            Открыть проводник и выбрать папку с файлами модели, скриптами или инструкциями — дневник всё сам проверит и подготовит.
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        data-testid="custom-ai-choice-service"
                        onClick={() => setStep('service_select')}
                        className="group flex flex-col items-start gap-3 rounded-2xl bg-slate-50/70 p-4 text-left transition-all hover:bg-blue-50/50 dark:bg-slate-800/50 dark:hover:bg-blue-950/30"
                      >
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-sm">
                          <Server className="h-5 w-5" />
                        </span>
                        <div className="space-y-1">
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            Через сервис
                          </div>
                          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                            Подключиться к Ollama, LM Studio, llama.cpp или vLLM с автопоиском моделей на видеокарте и оперативной памяти.
                          </p>
                        </div>
                      </button>
                    </div>
                  </motion.div>
                )}

                {step === 'local_folder' && (
                  <motion.div
                    key="step-folder"
                    data-motion="true"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-4"
                  >
                    {hardware && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Cpu className="h-3.5 w-3.5 text-emerald-500" />
                          {hardware.cpuCores} ядер
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <HardDrive className="h-3.5 w-3.5 text-blue-500" />
                          ОЗУ: {hardware.totalRamGb} ГБ (свободно {hardware.freeRamGb} ГБ)
                        </span>
                        {hardware.gpus.length > 0 && (
                          <span className="truncate font-medium">
                            GPU: {hardware.gpus[0]}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="rounded-xl border-2 bg-slate-50/60 p-4 text-center dark:bg-slate-800/40">
                      <button
                        type="button"
                        data-testid="pick-local-ai-folder-btn"
                        disabled={pickingFolder}
                        onClick={() => {
                          if (desktop) {
                            void handlePickFolderDesktop();
                          } else {
                            folderInputRef.current?.click();
                          }
                        }}
                        className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        {pickingFolder ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FolderOpen className="h-4 w-4" />
                        )}
                        <span>{folderPath ? 'Выбрать другую папку' : 'Открыть проводник и выбрать папку'}</span>
                      </button>
                      <input
                        ref={folderInputRef}
                        type="file"
                        multiple
                        className="hidden"
                        onChange={handlePickFolderWeb}
                        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                      />
                      <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {desktop
                          ? 'Дневник найдёт GGUF-модели, Modelfile, скрипты и инструкции и подготовит рабочее окно.'
                          : 'В браузере файлы читаются как контекст и план запуска; полный доступ к видеокарте и ОЗУ доступен в приложении для Windows.'}
                      </p>
                    </div>

                    {folderScan && (
                      <div className="space-y-2 rounded-xl bg-emerald-50/60 p-3 text-xs text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                        <div className="flex items-center gap-2 font-semibold">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span className="truncate">Папка: {folderPath}</span>
                        </div>
                        <p className="text-[11px] leading-relaxed opacity-90">{folderScan.summary}</p>
                        <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px]">
                          {folderScan.modelFiles.length > 0 && (
                            <span className="rounded bg-emerald-200/70 px-1.5 py-0.5 font-semibold dark:bg-emerald-900/70">
                              Моделей: {folderScan.modelFiles.length}
                            </span>
                          )}
                          {folderScan.scriptFiles.length > 0 && (
                            <span className="rounded bg-emerald-200/70 px-1.5 py-0.5 font-semibold dark:bg-emerald-900/70">
                              Скриптов: {folderScan.scriptFiles.length}
                            </span>
                          )}
                          {contextFiles.length > 0 && (
                            <span className="rounded bg-emerald-200/70 px-1.5 py-0.5 font-semibold dark:bg-emerald-900/70">
                              Файлов контекста: {contextFiles.length}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="space-y-1">
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Название
                        </span>
                        <input
                          type="text"
                          data-testid="custom-ai-name-input"
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            setFormError('');
                          }}
                          placeholder="Например: Мой локальный агент"
                          className="w-full rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-900 focus:outline-none dark:bg-slate-800 dark:text-slate-100"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Локальный адрес движка
                        </span>
                        <input
                          type="url"
                          value={localEndpointUrl}
                          onChange={(e) => setLocalEndpointUrl(e.target.value)}
                          placeholder="http://localhost:11434"
                          className="w-full rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-900 focus:outline-none dark:bg-slate-800 dark:text-slate-100"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Имя модели (необязательно)
                      </span>
                      <input
                        type="text"
                        value={localModelName}
                        onChange={(e) => setLocalModelName(e.target.value)}
                        placeholder="Например: llama3.2, qwen2.5-coder"
                        className="w-full rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-900 focus:outline-none dark:bg-slate-800 dark:text-slate-100"
                      />
                    </label>

                    {renderIconPicker()}

                    {formError && (
                      <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                        {formError}
                      </p>
                    )}

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        data-testid="custom-ai-save-folder-btn"
                        onClick={handleSaveLocalFolder}
                        className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        Подготовить и добавить
                      </button>
                    </div>
                  </motion.div>
                )}

                {step === 'service_select' && (
                  <motion.div
                    key="step-service-select"
                    data-motion="true"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.16 }}
                    className="grid gap-3 sm:grid-cols-2"
                  >
                    {LOCAL_AI_SERVICES.map((svc) => (
                      <button
                        key={svc.id}
                        type="button"
                        data-testid={`local-service-card-${svc.id}`}
                        onClick={() => handleChooseService(svc.id)}
                        className="flex flex-col items-center gap-2.5 rounded-2xl bg-slate-50/70 p-4 text-center transition-all hover:bg-blue-50/50 dark:bg-slate-800/50 dark:hover:bg-blue-950/30"
                      >
                        <LocalServiceIcon serviceId={svc.id} size="xl" />
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {svc.name}
                        </div>
                        <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                          {svc.description}
                        </p>
                      </button>
                    ))}
                  </motion.div>
                )}

                {step === 'service_config' && (() => {
                  const meta = LOCAL_AI_SERVICE_MAP[selectedService];
                  return (
                    <motion.div
                      key="step-service-config"
                      data-motion="true"
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-4"
                    >
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                        <div className="flex min-w-0 items-center gap-3">
                          <LocalServiceIcon serviceId={meta.id} size="lg" />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {meta.name}
                            </div>
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {meta.hint}
                            </p>
                          </div>
                        </div>
                        <a
                          href={meta.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <span>Сайт</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Адрес сервера
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="url"
                            data-testid="local-service-url-input"
                            value={serviceUrl}
                            onChange={(e) => {
                              setServiceUrl(e.target.value);
                              setProbeStatus('idle');
                              setFormError('');
                            }}
                            placeholder={meta.defaultBaseUrl}
                            className="min-w-0 flex-1 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-900 focus:outline-none dark:bg-slate-800 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            data-testid="local-service-probe-btn"
                            disabled={probing}
                            onClick={() => void handleProbeService()}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-700 dark:hover:bg-slate-600"
                          >
                            {probing ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            <span>Подключить</span>
                          </button>
                        </div>

                        {probeStatus === 'ok' && (
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Подключено! Найдено моделей: {availableModels.length}
                            </span>
                          </div>
                        )}
                        {probeStatus === 'error' && (
                          <div className="flex items-start gap-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                            <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{probeError}</span>
                          </div>
                        )}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="space-y-1">
                          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Название в меню
                          </span>
                          <input
                            type="text"
                            data-testid="custom-ai-name-input"
                            value={name}
                            onChange={(e) => {
                              setName(e.target.value);
                              setFormError('');
                            }}
                            placeholder={meta.name}
                            className="w-full rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-900 focus:outline-none dark:bg-slate-800 dark:text-slate-100"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Модель
                          </span>
                          {availableModels.length > 0 ? (
                            <select
                              value={chosenModel}
                              onChange={(e) => setChosenModel(e.target.value)}
                              className="w-full rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-900 focus:outline-none dark:bg-slate-800 dark:text-slate-100"
                            >
                              {availableModels.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              data-testid="local-service-model-input"
                              value={chosenModel}
                              onChange={(e) => setChosenModel(e.target.value)}
                              placeholder="Напр. qwen2.5:7b"
                              className="w-full rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-900 focus:outline-none dark:bg-slate-800 dark:text-slate-100"
                            />
                          )}
                        </label>
                      </div>

                      {renderIconPicker()}

                      {formError && (
                        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                          {formError}
                        </p>
                      )}

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={onClose}
                          className="rounded-lg px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          Отмена
                        </button>
                        <button
                          type="button"
                          data-testid="custom-ai-save-service-btn"
                          onClick={handleSaveService}
                          className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                        >
                          Добавить нейросеть
                        </button>
                      </div>
                    </motion.div>
                  );
                })()}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
