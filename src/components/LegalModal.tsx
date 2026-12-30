import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ShieldCheck, X } from 'lucide-react';
import { APP_AUTHOR, APP_VERSION } from '../utils/storageMigration';

interface LegalModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LegalModal({ isOpen, onClose }: LegalModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
    <motion.div
      key="legal-fullscreen-modal"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 14 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[80] flex flex-col bg-white dark:bg-slate-950"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-fullscreen-title"
      data-testid="legal-fullscreen-modal"
    >
      {/* Top sticky header with close X */}
      <div className="flex shrink-0 items-center justify-between bg-white px-4 py-3.5 sm:px-8 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-blue-700 dark:text-blue-400" />
          <div>
            <h2
              id="legal-fullscreen-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Правовая информация, авторские права и правила пользования
            </h2>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
              Версия {APP_VERSION} · Правообладатель и автор: {APP_AUTHOR}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть правовую информацию"
          data-testid="close-legal-modal-btn"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Fullscreen scrollable legal content */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-3xl space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <section className="space-y-2 rounded-xl bg-slate-50/70 p-4 dark:bg-slate-900/70">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              1. Авторство и исключительные права
            </h3>
            <p>
              Все исключительные права на программное обеспечение «Дневник ДЗ», его исходный код, дизайн-систему, структуру экранов, логику расчёта времени выхода, алгоритмы уведомлений, конспектов и пользовательского интерфейса принадлежат автору и правообладателю — <strong>{APP_AUTHOR}</strong>.
            </p>
            <p>
              Ни одно третье лицо не вправе присваивать авторство, переименовывать продукт с удалением указания автора, выдавать данное приложение или его модифицированные копии за собственную разработку, а также осуществлять коммерческое распространение, продажу или передачу прав без письменного согласия правообладателя.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              2. Условия лицензии и использования
            </h3>
            <p>
              Пользователю предоставляется простая (неисключительная) безвозмездная лицензия на личное некоммерческое использование приложения для учёбы в школах, гимназиях, лицеях, колледжах, техникумах, академиях и вузах.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Разрешено вводить собственное расписание, домашние задания, конспекты и делиться экспортами с одногруппниками или одноклассниками.</li>
              <li>Запрещены декомпиляция, реинжиниринг, удаление сведений об авторе и версии, а также публикация клонов под своим именем в магазинах приложений или сторонних каталогах.</li>
              <li>Автор оставляет за собой право выпускать обновления с сохранением локальных данных пользователя.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              3. Конфиденциальность и хранение данных
            </h3>
            <p>
              Ваши задания, оценки, расписание, конспекты и настройки хранятся локально в памяти вашего устройства (LocalStorage и IndexedDB). Приложение не продаёт и не передаёт персональные учебные данные рекламным сетям или третьим лицам.
            </p>
            <p>
              Внешние обращения выполняются исключительно по явному запросу пользователя: при распознавании загруженных вами файлов расписания (PDF/фото/Excel) и при получении картографических данных остановок (OpenStreetMap / OSRM).
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              4. Ответственность и точность данных
            </h3>
            <p>
              Приложение носит вспомогательный информационный характер. Итоговую точность распознанного из файлов расписания, времени прибытия общественного транспорта и системных уведомлений операционной системы пользователь проверяет самостоятельно; правообладатель не несёт ответственности за сбои сторонних сервисов геолокации, карт или ограничения энергосбережения конкретного устройства.
            </p>
          </section>

          <div className="pt-4 text-xs text-slate-500 dark:text-slate-400">
            © {new Date().getFullYear()} {APP_AUTHOR}. Все права защищены. Версия приложения: {APP_VERSION}.
          </div>
        </div>
      </div>
    </motion.div>
      )}
    </AnimatePresence>
  );
}
