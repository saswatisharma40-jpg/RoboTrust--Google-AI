import { useState, type FormEvent } from 'react';
import { User } from 'lucide-react';
import { authApi } from '../../services/authApi';
import { ApiClientError } from '../../services/apiClient';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';

export function ProfileView() {
  const { user, updateUser } = useAuth();
  const { pushToast } = useToast();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [avatarError, setAvatarError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  if (!user) return null;

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await authApi.updateProfile({ fullName, department });
      updateUser(res.user);
      pushToast({
        title: 'Profile saved',
        description: 'Your account details have been updated.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Update failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to save profile',
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Account Profile
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Maintain your operator identity and department assignment.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div className="flex items-center gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          {!avatarError ? (
            <img
              src="/src/assets/images/avatar_fleet_director_1797317332572.jpg"
              alt={user.fullName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-800 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 shrink-0">
              <User className="w-7 h-7" />
            </div>
          )}
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{user.fullName}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {user.email} <span aria-hidden="true">·</span> {user.roleLabel}
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Department
            </label>
            <input
              type="text"
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <span className="block text-xs text-slate-500 dark:text-slate-400">Assigned Role</span>
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{user.roleLabel}</span>
            </div>
            <div>
              <span className="block text-xs text-slate-500 dark:text-slate-400">Account Created</span>
              <span className="text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {new Date(user.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
