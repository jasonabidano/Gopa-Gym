import { useEffect, useState } from 'react';
import { Button, Field, Modal, Notice, inputCls } from './ui';

const EMPTY = { current: '', next: '', confirm: '' };

export default function ChangePasswordModal({ open, onClose, onSubmit }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(EMPTY);
    setErrors({});
    setMessage(null);
    setSaving(false);
  }, [open]);

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.current) next.current = 'Password saat ini wajib diisi.';
    if (form.next.length < 8) next.next = 'Password baru minimal 8 karakter.';
    else if (form.next === form.current) next.next = 'Password baru harus berbeda dari password saat ini.';
    if (form.confirm !== form.next) next.confirm = 'Konfirmasi password belum sama.';
    setErrors(next);
    setMessage(null);
    if (Object.keys(next).length) return;

    setSaving(true);
    const res = await onSubmit(form.current, form.next);
    setSaving(false);
    if (!res?.ok) {
      setMessage({ ok: false, text: res?.msg || 'Password gagal diubah.' });
      return;
    }
    setForm(EMPTY);
    setMessage({
      ok: true,
      text: 'Password berhasil diubah. Gunakan password baru saat login berikutnya.',
    });
  };

  return (
    <Modal open={open} title="Ganti password" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Password saat ini" error={errors.current}>
          <input
            type="password"
            className={inputCls}
            autoComplete="current-password"
            value={form.current}
            onChange={(e) => setForm({ ...form, current: e.target.value })}
          />
        </Field>
        <Field label="Password baru" error={errors.next}>
          <input
            type="password"
            className={inputCls}
            autoComplete="new-password"
            placeholder="Minimal 8 karakter"
            value={form.next}
            onChange={(e) => setForm({ ...form, next: e.target.value })}
          />
        </Field>
        <Field label="Ulangi password baru" error={errors.confirm}>
          <input
            type="password"
            className={inputCls}
            autoComplete="new-password"
            value={form.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
          />
        </Field>

        {message && <Notice ok={message.ok}>{message.text}</Notice>}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" type="button" onClick={onClose}>
            Tutup
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Menyimpan…' : 'Simpan password'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
