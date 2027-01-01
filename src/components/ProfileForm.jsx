import { useState } from "react";
import { ImagePlus } from "lucide-react";
import Avatar from "./Avatar.jsx";
import DraftNote from "./DraftNote.jsx";
import { CATS, photoToAvatar } from "../lib/avatar.js";
import { useDraft } from "../lib/drafts.js";
import { saveProfile } from "../lib/store.js";
import { showToast } from "../lib/toast.js";

const CAT_NAMES = { wave: "揮手", sit: "坐著", sleep: "睡覺", suitcase: "行李箱", coin: "金幣", cheer: "歡呼" };

export default function ProfileForm({ user, onDone }) {
    const { value: { name, avatar, photo }, setValue, restored, finish, reset } = useDraft(`profile:${user.id}`, {
        name: user.name, avatar: user.avatar, photo: user.avatar.startsWith("data:") ? user.avatar : "",
    }, [user.name, user.avatar]);
    const set = (patch) => setValue((v) => ({ ...v, ...patch }));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const pick = async (e) => {
        const file = e.target.files[0];
        e.target.value = ""; // 同一張照片可以再選一次
        if (!file) return;
        try {
            const next = await photoToAvatar(file);
            set({ photo: next, avatar: next });
            setError("");
        } catch (err) {
            console.error("讀取照片失敗", err);
            setError("這張照片打不開，請換一張");
        }
    };
    const submit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setError("");
        try {
            const trimmed = name.trim();
            // 和 Google 一樣就不另外存，之後 Google 改名也會跟著變
            await saveProfile(trimmed === user.googleName ? "" : trimmed, avatar);
            finish();
            showToast("已更新個人檔案");
            onDone();
        } catch (err) {
            console.error("儲存個人檔案失敗", err);
            setError("沒有存成功，請確認網路和登入狀態後再試");
            setSaving(false);
        }
    };

    const options = [
        { value: "", label: user.picture ? "Google 頭像" : "名字第一個字" },
        ...(photo ? [{ value: photo, label: "我的照片" }] : []),
        ...CATS.map((c) => ({ value: `cat:${c}`, label: `貓咪：${CAT_NAMES[c]}` })),
    ];

    return (
        <form className="form" onSubmit={submit}>
            {restored && <DraftNote editing onReset={reset} />}
            <Avatar person={{ name: name || user.googleName, avatar, picture: user.picture }} className="large" />
            <fieldset className="field">
                <legend>頭像</legend>
                <div className="avatar-options">
                    {options.map((o) => (
                        <label key={o.label}>
                            <input type="radio" name="avatar" aria-label={o.label} checked={avatar === o.value} onChange={() => set({ avatar: o.value })} />
                            <Avatar person={{ name: name || user.googleName, avatar: o.value, picture: user.picture }} />
                        </label>
                    ))}
                    <label className="upload">
                        <input type="file" accept="image/*" aria-label="上傳照片" onChange={pick} />
                        <span><ImagePlus size={22} /></span>
                    </label>
                </div>
                <p className="hint">第一個是{options[0].label}，最後一個可以上傳照片。</p>
            </fieldset>
            <label className="field">
                <span>名字</span>
                <input value={name} onChange={(e) => set({ name: e.target.value })} maxLength={30} placeholder={user.googleName} autoComplete="nickname" />
            </label>
            <p className="hint">同行的旅伴會看到。名字留空就用 Google 的「{user.googleName}」。</p>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="form-actions">
                <button type="button" className="btn" onClick={() => { finish(); onDone(); }}>取消</button>
                <button type="submit" className="btn primary" disabled={saving}>{saving ? "儲存中…" : "儲存"}</button>
            </div>
        </form>
    );
}
