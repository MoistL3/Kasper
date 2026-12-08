import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import Avatar from '../components/Avatar';
import SelectionCart from '../components/SelectionCart';
import { Alert, Icon } from '../components/UI';
import { useAuth } from '../context/auth-context';
import { useProfile } from '../context/profile-context';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // keep in sync with the backend limit
const MAX_BIO_LENGTH = 300;

const HOME_ITEMS = [
    { id: 'item-1', title: 'Course planner checklist', category: 'Academic' },
    { id: 'item-2', title: 'Weekly study schedule review', category: 'Schedule' },
    { id: 'item-3', title: 'Lecture notes & folder files', category: 'Folders' },
    { id: 'item-4', title: 'Pending tasks batch', category: 'Tasks' },
];

const errorMessage = (err, fallback) => err.response?.data?.message || fallback;

function Notice({ type, message }) {
    if (type === 'error') return <Alert message={message} />;
    return (
        <div
            role="status"
            className="flex gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.08] px-3.5 py-3 text-[13px] leading-5 text-emerald-300"
        >
            <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-emerald-400/70 text-[10px] font-bold">
                ✓
            </span>
            <span>{message}</span>
        </div>
    );
}

function InfoRow({ label, value }) {
    return (
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] py-3 last:border-b-0">
            <span className="text-xs font-medium uppercase tracking-[0.1em] text-slate-600">{label}</span>
            <span className="truncate text-sm text-slate-200">{value}</span>
        </div>
    );
}

export default function Profile() {
    const navigate = useNavigate();
    const { user, changePassword, deleteAccount, logout } = useAuth();
    const {
        profile,
        error: loadError,
        refresh,
        saveBio,
        uploadAvatar,
        removeAvatar,
    } = useProfile();

    const fileInputRef = useRef(null);
    const [bioDraft, setBioDraft] = useState(null); // null = untouched, show server value
    const [savingBio, setSavingBio] = useState(false);
    const [avatarBusy, setAvatarBusy] = useState(false);
    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message }
    const [cartItems, setCartItems] = useState([]);
    const [passwordFields, setPasswordFields] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    });
    const [changingPassword, setChangingPassword] = useState(false);
    const [deletePassword, setDeletePassword] = useState('');
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deletingAccount, setDeletingAccount] = useState(false);

    if (!profile) {
        return (
            <AppLayout>
                <div className="flex flex-1 items-center justify-center">
                    {loadError ? (
                        <div className="w-full max-w-sm space-y-4 text-center">
                            <Alert message={loadError} />
                            <button
                                type="button"
                                onClick={refresh}
                                className="h-10 rounded-lg border border-white/[0.09] px-4 text-xs font-medium text-slate-300 transition hover:bg-white/[0.04] hover:text-white"
                            >
                                Try again
                            </button>
                        </div>
                    ) : (
                        <div className="size-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
                    )}
                </div>
            </AppLayout>
        );
    }


    const bio = bioDraft ?? profile.bio ?? '';
    const isDirty = bioDraft !== null && bioDraft !== (profile.bio ?? '');

    function toggleCartItem(item) {
        setCartItems((prev) =>
            prev.some((i) => i.id === item.id)
                ? prev.filter((i) => i.id !== item.id)
                : [...prev, item]
        );
    }

    function removeCartItem(id) {
        setCartItems((prev) => prev.filter((i) => i.id !== id));
    }

    function clearCartItems() {
        setCartItems([]);
    }

    async function handleFileChange(event) {
        const file = event.target.files?.[0];
        event.target.value = ''; // lets the user pick the same file again later
        if (!file) return;

        setFeedback(null);
        if (!ALLOWED_TYPES.includes(file.type)) {
            setFeedback({ type: 'error', message: 'Only JPEG, PNG or WebP images are allowed.' });
            return;
        }
        if (file.size > MAX_AVATAR_SIZE) {
            setFeedback({ type: 'error', message: 'Image is too large. Max size is 2MB.' });
            return;
        }

        setAvatarBusy(true);
        try {
            await uploadAvatar(file);
            setFeedback({ type: 'success', message: 'Profile photo updated.' });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: errorMessage(err, 'Could not upload the photo. Please try again.'),
            });
        } finally {
            setAvatarBusy(false);
        }
    }

    async function handleRemoveAvatar() {
        setFeedback(null);
        setAvatarBusy(true);
        try {
            await removeAvatar();
            setFeedback({ type: 'success', message: 'Profile photo removed.' });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: errorMessage(err, 'Could not remove the photo. Please try again.'),
            });
        } finally {
            setAvatarBusy(false);
        }
    }

    async function handleSaveBio(event) {
        event.preventDefault();
        if (!isDirty) return;

        setFeedback(null);
        setSavingBio(true);
        try {
            await saveBio(bio);
            setBioDraft(null);
            setFeedback({ type: 'success', message: 'Profile updated.' });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: errorMessage(err, 'Could not save your profile. Please try again.'),
            });
        } finally {
            setSavingBio(false);
        }
    }

    async function handleChangePassword(event) {
        event.preventDefault();
        setFeedback(null);

        if (!passwordFields.currentPassword) {
            setFeedback({ type: 'error', message: 'Enter your current password.' });
            return;
        }
        if (passwordFields.newPassword.length < 8 || passwordFields.newPassword.length > 72) {
            setFeedback({ type: 'error', message: 'Password must be between 8 and 72 characters.' });
            return;
        }
        if (passwordFields.newPassword !== passwordFields.confirmPassword) {
            setFeedback({ type: 'error', message: 'New passwords do not match.' });
            return;
        }

        setChangingPassword(true);
        try {
            const message = await changePassword(
                passwordFields.currentPassword,
                passwordFields.newPassword
            );
            setPasswordFields({ currentPassword: '', newPassword: '', confirmPassword: '' });
            setFeedback({ type: 'success', message });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: errorMessage(err, 'Could not change your password. Please try again.'),
            });
        } finally {
            setChangingPassword(false);
        }
    }

    async function handleDeleteAccount(event) {
        event.preventDefault();
        setFeedback(null);
        setDeletingAccount(true);
        try {
            await deleteAccount(deletePassword);
            logout();
            navigate('/login', { replace: true });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: errorMessage(err, 'Could not delete your account. Please try again.'),
            });
            setDeletingAccount(false);
        }
    }

    return (
        <AppLayout>
            <div className="mb-8">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-600">Account</p>
                <h1 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white">
                    Your profile
                </h1>
            </div>

            {feedback && (
                <div className="mb-6 w-full max-w-none">
                    <Notice type={feedback.type} message={feedback.message} />
                </div>
            )}

            <div className="grid w-full max-w-none items-start gap-6 lg:grid-cols-[280px_1fr]">
                {/* Avatar */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
                    <h2 className="text-sm font-semibold text-white">Profile photo</h2>
                    <p className="mt-1 text-xs text-slate-500">JPG, PNG or WebP. Max 2MB.</p>

                    <div className="mt-6 flex flex-col items-center gap-5">
                        <div className="relative">
                            <Avatar
                                src={profile.avatarUrl}
                                name={user?.name}
                                className="size-28"
                                textClassName="text-3xl"
                            />
                            {avatarBusy && (
                                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60">
                                    <div className="size-6 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                </div>
                            )}
                        </div>

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleFileChange}
                            className="hidden"
                        />

                        <div className="flex w-full flex-col gap-2">
                            <button
                                type="button"
                                disabled={avatarBusy}
                                onClick={() => fileInputRef.current?.click()}
                                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-violet-500 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                <Icon name="camera" className="size-4" />
                                {profile.avatarUrl ? 'Change photo' : 'Upload photo'}
                            </button>

                            {profile.avatarUrl && (
                                <button
                                    type="button"
                                    disabled={avatarBusy}
                                    onClick={handleRemoveAvatar}
                                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/[0.09] text-xs font-medium text-slate-400 transition hover:border-red-500/30 hover:bg-red-500/[0.06] hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    <Icon name="trash" className="size-4" />
                                    Remove photo
                                </button>
                            )}
                        </div>
                    </div>
                </section>

                {/* Details */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
                    <h2 className="text-sm font-semibold text-white">Account details</h2>
                    <div className="mt-3">
                        <InfoRow label="Name" value={user?.name} />
                        <InfoRow label="Email" value={user?.email} />
                        {user?.role !== 'admin' && (
                            <>
                                <InfoRow label="College" value={user?.college || '—'} />
                                <InfoRow label="Department" value={user?.department || '—'} />
                            </>
                        )}
                        <InfoRow label="Role" value={user?.role || 'student'} />
                    </div>

                    <form onSubmit={handleSaveBio} className="mt-6">
                        <div className="mb-2 flex items-center justify-between">
                            <label htmlFor="bio" className="text-[13px] font-medium text-slate-300">
                                Bio
                            </label>
                            <span
                                className={`text-xs ${
                                    bio.length > MAX_BIO_LENGTH ? 'text-red-400' : 'text-slate-500'
                                }`}
                            >
                                {bio.length}/{MAX_BIO_LENGTH}
                            </span>
                        </div>
                        <textarea
                            id="bio"
                            rows={5}
                            value={bio}
                            disabled={savingBio}
                            onChange={(event) => setBioDraft(event.target.value)}
                            placeholder="Tell your team a little about yourself"
                            className="w-full resize-none rounded-lg border border-white/10 bg-[#111720] px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10 disabled:opacity-50"
                        />

                        <div className="mt-4 flex justify-end">
                            <button
                                type="submit"
                                disabled={!isDirty || savingBio || bio.length > MAX_BIO_LENGTH}
                                className="h-10 rounded-lg bg-white px-5 text-xs font-semibold text-slate-950 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                {savingBio ? 'Saving...' : 'Save changes'}
                            </button>
                        </div>
                    </form>
                </section>
            </div>

            {user?.role !== 'admin' && (
                <div className="mt-8 grid w-full max-w-none items-start gap-6 lg:grid-cols-2">
                    <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
                        <h2 className="text-sm font-semibold text-white">Change password</h2>
                        <p className="mt-1 text-xs text-slate-500">
                            Enter your current password to set a new password.
                        </p>
                        <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
                            <div>
                                <label htmlFor="current-password" className="mb-2 block text-[13px] font-medium text-slate-300">
                                    Current password
                                </label>
                                <input
                                    id="current-password"
                                    type="password"
                                    autoComplete="current-password"
                                    value={passwordFields.currentPassword}
                                    onChange={(event) => setPasswordFields((prev) => ({ ...prev, currentPassword: event.target.value }))}
                                    className="h-11 w-full rounded-lg border border-white/10 bg-[#111720] px-3.5 text-sm text-white outline-none transition focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10"
                                />
                            </div>
                            <div>
                                <label htmlFor="new-password" className="mb-2 block text-[13px] font-medium text-slate-300">
                                    New password
                                </label>
                                <input
                                    id="new-password"
                                    type="password"
                                    autoComplete="new-password"
                                    value={passwordFields.newPassword}
                                    onChange={(event) => setPasswordFields((prev) => ({ ...prev, newPassword: event.target.value }))}
                                    className="h-11 w-full rounded-lg border border-white/10 bg-[#111720] px-3.5 text-sm text-white outline-none transition focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10"
                                />
                            </div>
                            <div>
                                <label htmlFor="confirm-password" className="mb-2 block text-[13px] font-medium text-slate-300">
                                    Confirm new password
                                </label>
                                <input
                                    id="confirm-password"
                                    type="password"
                                    autoComplete="new-password"
                                    value={passwordFields.confirmPassword}
                                    onChange={(event) => setPasswordFields((prev) => ({ ...prev, confirmPassword: event.target.value }))}
                                    className="h-11 w-full rounded-lg border border-white/10 bg-[#111720] px-3.5 text-sm text-white outline-none transition focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={changingPassword}
                                className="h-10 w-full rounded-lg bg-violet-500 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {changingPassword ? 'Changing...' : 'Change password'}
                            </button>
                        </form>
                    </section>

                    <section className="rounded-2xl border border-red-500/20 bg-red-500/[0.04] p-6">
                        <h2 className="text-sm font-semibold text-red-300">Delete account</h2>
                        <p className="mt-1 text-xs text-slate-500">
                            This permanently removes your profile, tasks, folders, files, schedule and AI chats.
                        </p>

                        {!confirmingDelete ? (
                            <button
                                type="button"
                                onClick={() => setConfirmingDelete(true)}
                                className="mt-5 h-10 w-full rounded-lg border border-red-500/30 text-xs font-semibold text-red-300 transition hover:bg-red-500/[0.08]"
                            >
                                Delete my account
                            </button>
                        ) : (
                            <form onSubmit={handleDeleteAccount} className="mt-5 space-y-3">
                                <label htmlFor="delete-password" className="block text-[13px] font-medium text-slate-300">
                                    Confirm with your password
                                </label>
                                <input
                                    id="delete-password"
                                    type="password"
                                    autoComplete="current-password"
                                    value={deletePassword}
                                    onChange={(event) => setDeletePassword(event.target.value)}
                                    className="h-11 w-full rounded-lg border border-red-500/20 bg-[#111720] px-3.5 text-sm text-white outline-none transition focus:border-red-400/50 focus:ring-4 focus:ring-red-500/10"
                                />
                                <button
                                    type="submit"
                                    disabled={deletingAccount || !deletePassword}
                                    className="h-10 w-full rounded-lg bg-red-500 text-xs font-semibold text-white transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {deletingAccount ? 'Deleting...' : 'Permanently delete account'}
                                </button>
                                <button
                                    type="button"
                                    disabled={deletingAccount}
                                    onClick={() => {
                                        setConfirmingDelete(false);
                                        setDeletePassword('');
                                    }}
                                    className="h-10 w-full rounded-lg border border-white/[0.09] text-xs font-medium text-slate-400 transition hover:text-white"
                                >
                                    Cancel
                                </button>
                            </form>
                        )}
                    </section>
                </div>
            )}

            {user?.role !== 'admin' && (
                <div className="mt-8 grid w-full max-w-none items-start gap-6 lg:grid-cols-[1fr_320px]">
                    <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
                        <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
                            Quick selection
                        </p>
                        <h2 className="mt-1 text-sm font-semibold text-white">
                            Available items
                        </h2>
                        <p className="mt-1 text-xs text-slate-500">
                            Add or remove items to stage and review your selection.
                        </p>

                        <ul className="mt-4 space-y-2.5">
                            {HOME_ITEMS.map((item) => {
                                const selected = cartItems.some((i) => i.id === item.id);
                                return (
                                    <li
                                        key={item.id}
                                        className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#111720] px-3.5 py-2.5"
                                    >
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-medium text-white">{item.title}</p>
                                            <p className="text-xs text-slate-500">{item.category}</p>
                                        </div>

                                        <button
                                            type="button"
                                            aria-pressed={selected}
                                            onClick={() => toggleCartItem(item)}
                                            className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                                                selected
                                                    ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                                    : 'border-white/10 bg-[#0c1017] text-slate-200 hover:border-violet-400/50 hover:text-white'
                                            }`}
                                        >
                                            {selected ? 'Added ✓' : '+ Add'}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>

                    <SelectionCart
                        items={cartItems}
                        onRemove={removeCartItem}
                        onClear={clearCartItems}
                    />
                </div>
            )}
        </AppLayout>
    );
}