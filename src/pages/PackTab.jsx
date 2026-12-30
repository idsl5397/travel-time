import { useState } from "react";
import { ChevronDown, ListPlus, Plus, X } from "lucide-react";
import Sheet from "../components/Sheet.jsx";
import { packingTemplates } from "../data/packingTemplates.js";
import { CATEGORIES } from "../lib/model.js";
import { addItems, removeItems, setChecked } from "../lib/store.js";
import { showToast } from "../lib/toast.js";

export default function PackTab({ trip, data }) {
    const [text, setText] = useState("");
    const [category, setCategory] = useState("其他");
    const [importing, setImporting] = useState(false);
    const items = data.items.filter((i) => i.tripId === trip.id);
    const packed = items.filter((i) => i.checked);

    const add = (e) => {
        e.preventDefault();
        const name = text.trim();
        if (!name) return;
        if (!addItems(trip.id, [{ text: name, category }])) return showToast(`清單裡已經有「${name}」`);
        setText("");
    };
    const uncheckAll = () => {
        const ids = packed.map((i) => i.id);
        setChecked(ids, false);
        showToast("已全部取消勾選", () => setChecked(ids, true));
    };
    const clear = (rows, message) => showToast(message, removeItems(rows.map((i) => i.id)));

    return (
        <>
            {items.length > 0 && (
                <div className="progress">
                    <p>
                        <b>{packed.length === items.length ? "都收好了，出發吧" : `還有 ${items.length - packed.length} 樣沒收`}</b>
                        <span>{packed.length}/{items.length}</span>
                    </p>
                    <progress value={packed.length} max={items.length} aria-label="打包進度" />
                </div>
            )}

            <form className="pack-add" onSubmit={add}>
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder="新增要帶的東西" aria-label="物品名稱" maxLength={60} />
                <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="分類">
                    {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
                <button className="btn primary" aria-label="加入"><Plus size={20} /></button>
            </form>

            {items.length === 0 && (
                <div className="empty slim">
                    <h2>行李清單是空的</h2>
                    <p>從模板或之前的旅程帶入，再刪改成這趟要的。</p>
                    <button type="button" className="btn primary" onClick={() => setImporting(true)}><ListPlus size={18} />帶入清單</button>
                </div>
            )}

            {CATEGORIES.map((c) => {
                const rows = items.filter((i) => i.category === c);
                if (!rows.length) return null;
                const done = rows.filter((i) => i.checked).length;
                return (
                    <details key={c} className="pack-group" open>
                        <summary><b>{c}</b><span>{done}/{rows.length}</span><ChevronDown size={18} /></summary>
                        <ul>
                            {rows.map((i) => (
                                <li key={i.id}>
                                    <label>
                                        <input type="checkbox" checked={i.checked} onChange={(e) => setChecked([i.id], e.target.checked)} />
                                        <span>{i.text}</span>
                                    </label>
                                    <button type="button" className="icon-btn" aria-label={`刪除 ${i.text}`}
                                        onClick={() => clear([i], `已刪除「${i.text}」`)}><X size={18} /></button>
                                </li>
                            ))}
                        </ul>
                    </details>
                );
            })}

            {items.length > 0 && (
                <div className="pack-actions">
                    <button type="button" className="btn" onClick={() => setImporting(true)}><ListPlus size={18} />帶入清單</button>
                    {packed.length > 0 && <button type="button" className="btn" onClick={uncheckAll}>全部取消勾選</button>}
                    <button type="button" className="btn danger" onClick={() => clear(items, "已清空行李清單")}>清空</button>
                </div>
            )}
            {importing && <ImportSheet trip={trip} data={data} onClose={() => setImporting(false)} />}
        </>
    );
}

function ImportSheet({ trip, data, onClose }) {
    const others = data.trips
        .filter((t) => t.id !== trip.id)
        .sort((a, b) => b.startDate.localeCompare(a.startDate))
        .map((t) => ({ id: t.id, name: t.title, items: data.items.filter((i) => i.tripId === t.id) }))
        .filter((t) => t.items.length > 0);

    const pick = (source) => {
        const n = addItems(trip.id, source.items);
        onClose();
        showToast(n ? `已加入 ${n} 樣` : "這些東西清單裡都有了");
    };
    const row = (s) => (
        <li key={s.id}>
            <button type="button" onClick={() => pick(s)}>
                <b>{s.name}</b><span className="muted">{s.description ? `${s.description}・` : ""}{s.items.length} 樣</span>
            </button>
        </li>
    );

    return (
        <Sheet title="帶入清單" onClose={onClose}>
            <p className="hint">只會補上缺少的東西，不會蓋掉現有清單。</p>
            {others.length > 0 && <><h3 className="section-title">之前的旅程</h3><ul className="pick-list">{others.map(row)}</ul></>}
            <h3 className="section-title">模板</h3>
            <ul className="pick-list">{packingTemplates.map(row)}</ul>
        </Sheet>
    );
}
