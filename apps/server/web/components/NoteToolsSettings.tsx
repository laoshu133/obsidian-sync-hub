import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  dailyNotePath, DEFAULT_DATE_FORMAT, DEFAULT_TIME_FORMAT, formatDate, type NotesConfig,
} from '@/lib/web/note-tools';
import { settingsApi } from '../api';
import { getLang, useT } from '../i18n';
import { useStore } from '../store';

function Field({ name, value, onChange, placeholder, list, description }: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  list?: string;
  description?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{name}</label>
      <Input
        id={id}
        value={value}
        list={list}
        placeholder={placeholder}
        autoComplete="off"
        aria-describedby={description ? id + '-hint' : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {description && <p id={id + '-hint'} className="wrap-anywhere text-xs text-muted-foreground">{description}</p>}
    </div>
  );
}

function SettingsForm({ config, setConfig, onSave, onClose, saving }: {
  config: NotesConfig;
  setConfig: (config: NotesConfig) => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
  saving: boolean;
}) {
  const t = useT();
  const tree = useStore((state) => state.tree);
  const folderListId = useId();
  const noteListId = useId();
  const { dailyNotes, templates } = config;
  const lang = getLang();
  const date = new Date();
  let pathPreview;
  try {
    pathPreview = dailyNotePath({ ...dailyNotes, folder: dailyNotes.folder.trim().replace(/\/+$/, '') }, date, lang);
  } catch {
    pathPreview = null;
  }

  function update(group: keyof NotesConfig, key: string, value: string) {
    setConfig({ ...config, [group]: { ...config[group], [key]: value } });
  }

  return (
    <form onSubmit={onSave} className="mt-5">
      <fieldset disabled={saving} className="grid gap-4">
        <div className="grid max-h-[calc(100dvh-15rem)] gap-4 overflow-y-auto overscroll-contain p-1">
          <fieldset className="grid gap-3.5">
            <legend className="mb-3 text-sm font-semibold text-primary">{t('settings.daily')}</legend>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field name={t('settings.daily.folder')} value={dailyNotes.folder} list={folderListId}
                placeholder={t('settings.daily.folder.placeholder')} onChange={(value) => update('dailyNotes', 'folder', value)}
                description={t('settings.daily.folder.desc')} />
              <Field name={t('settings.dateFormat')} value={dailyNotes.format} placeholder={DEFAULT_DATE_FORMAT}
                onChange={(value) => update('dailyNotes', 'format', value)} description={<code>YYYY/MM/YYYY-MM-DD</code>} />
            </div>
            {pathPreview && <p className="wrap-anywhere text-xs text-muted-foreground">
              {t('settings.notes.pathPreview')} <code>{pathPreview}</code>
            </p>}
            <Field name={t('settings.daily.template')} value={dailyNotes.template} list={noteListId}
              placeholder={t('settings.daily.template.placeholder')} onChange={(value) => update('dailyNotes', 'template', value)}
              description={t('settings.daily.template.desc')} />
          </fieldset>
          <fieldset className="grid gap-3.5 border-t pt-2">
            <legend className="me-2 pe-2 text-sm font-semibold text-primary">{t('settings.templates')}</legend>
            <Field name={t('settings.templates.folder')} value={templates.folder} list={folderListId}
              placeholder={t('settings.templates.folder.placeholder')} onChange={(value) => update('templates', 'folder', value)}
              description={t('settings.templates.folder.desc')} />
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field name={t('settings.dateFormat')} value={templates.dateFormat} placeholder={DEFAULT_DATE_FORMAT}
                onChange={(value) => update('templates', 'dateFormat', value)}
                description={<code>{'{{date}}'} → {formatDate(date, templates.dateFormat || DEFAULT_DATE_FORMAT, lang)}</code>} />
              <Field name={t('settings.timeFormat')} value={templates.timeFormat} placeholder={DEFAULT_TIME_FORMAT}
                onChange={(value) => update('templates', 'timeFormat', value)}
                description={<code>{'{{time}}'} → {formatDate(date, templates.timeFormat || DEFAULT_TIME_FORMAT, lang)}</code>} />
            </div>
          </fieldset>
        </div>
        <div className="flex justify-end gap-2 border-t pt-3">
          <Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit">{t('common.save')}</Button>
        </div>
      </fieldset>
      <datalist id={folderListId}>
        <option value="/" />
        {tree.filter((item) => item.type === 'folder').map(({ path }) => <option key={path} value={path} />)}
      </datalist>
      <datalist id={noteListId}>
        {tree.filter((item) => item.type === 'file').map(({ path }) => <option key={path} value={path} />)}
      </datalist>
    </form>
  );
}

export default function NoteToolsSettings({ open, onOpenChange }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  const [config, setConfig] = useState<NotesConfig | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const title = t('settings.notes.title');

  useEffect(() => {
    if (!open) return;
    let active = true;
    setConfig(null);
    setError('');
    settingsApi.getNotes().then(
      (value) => { if (active) setConfig(value); },
      (error: Error) => { if (active) setError(error.message); },
    );
    return () => { active = false; };
  }, [open]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!config || saving) return;
    setSaving(true);
    setError('');
    try {
      await settingsApi.setNotes(config);
      onOpenChange(false);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!saving) onOpenChange(value); }}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="text-muted-foreground">
          <Settings2 size={16} aria-hidden="true" />
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle className="pr-8 text-lg font-semibold">{title}</DialogTitle>
        {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
        {config ? (
          <SettingsForm config={config} setConfig={setConfig} onSave={save}
            onClose={() => onOpenChange(false)} saving={saving} />
        ) : !error && <p role="status" className="mt-3 text-sm text-muted-foreground">{t('common.loading')}</p>}
      </DialogContent>
    </Dialog>
  );
}
