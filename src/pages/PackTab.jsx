import { useState } from "react";
import { Check, ListPlus, Plus, User, Users, X } from "lucide-react";
import FlightProgress from "../components/FlightProgress.jsx";
import Cat from "../components/Cat.jsx";
import { CategoryIcon } from "../components/Icons.jsx";
import Sheet from "../components/Sheet.jsx";
import { packingTemplates } from "../data/packingTemplates.js";
import { CATEGORIES } from "../lib/model.js";
import { addItems, removeItems, setChecked } from "../lib/store.js";
import { showToast } from "../lib/toast.js";

export default function PackTab({ trip, data }) {
    const [text, setText] = useState("");
    const [category, setCategory] = useState("其他");
    const [only, setOnly] = useState(null); // 只看某一類；null 為全部
    const [hideDone, setHideDone] = useState(false);
    const [importing, setImporting] = useState(false);
    const [scope, setScope] = useState("mine");
    const everything = data.items.filter((i) => i.tripId === trip.id);
    // 有旅伴時才分成個人和共用
    const split = data.members.filter((m) => m.tripId === trip.id).length > 1 || everything.some((i) => i.shared);
    const shared = split && scope === "shared";
    const items = everything.filter((i) => Boolean(i.shared) === shared);
    const packed = items.filter((i) => i.checked);
    const left = items.length - packed.length;
    // 某一類被刪光時自動回到全部
    const filter = items.some((i) => i.category === only) ? only : null;
    const groups = CATEGORIES.map((name) => {
        const all = items.filter((i) => i.category === name);
        return { name, all, done: all.filter((i) => i.checked).length, rows: hideDone ? all.filter((i) => !i.checked) : all };
    }).filter((g) => g.all.length);
    const shown = groups.filter((g) => (!filter || g.name === filter) && g.rows.length);

    const add = (e) => {
        e.preventDefault();
        const name = text.trim();
        if (!name) return;
        if (!addItems(trip.id, [{ text: name, category }], shared)) return showToast(`清單裡已經有「${name}」`);
        setText("");
        if (filter && filter !== category) setOnly(category);
    };
    const pickCategory = (name) => {
        const next = filter === name ? null : name;
        setOnly(next);
        if (next) setCategory(next); // 正在看哪一類，新增就放哪一類
    };
    const uncheckAll = () => {
        const ids = packed.map((i) => i.id);
        setChecked(ids, false);
        showToast("已全部取消勾選", () => setChecked(ids, true));
    };
    const clear = (rows, message) => showToast(message, removeItems(rows.map((i) => i.id)));

    return (
        <>
            {split && (
                <div className="segments" role="group" aria-label="行李清單">
                    <button type="button" aria-pressed={!shared} onClick={() => setScope("mine")}><User size={18} />我的</button>
                    <button type="button" aria-pressed={shared} onClick={() => setScope("shared")}><Users size={18} />大家共用</button>
                </div>
            )}
            {items.length > 0 && (
                <section className="pack-hero">
                    <Cat size={92} pose={left ? "suitcase" : "cheer"} />
                    <div>
                        <p><b>{left ? <>還有 <em>{left}</em> 樣沒收</> : "都收好了，出發吧！"}</b><span>{packed.length}/{items.length}</span></p>
                        <FlightProgress value={packed.length} max={items.length} label="打包進度" />
                    </div>
                </section>
            )}

            {groups.length > 1 && (
                <div className="cat-strip" role="group" aria-label="依分類查看">
                    {groups.map((g) => (
                        <button key={g.name} type="button" aria-pressed={filter === g.name} onClick={() => pickCategory(g.name)}>
                            <span className="ring" style={{ "--at": `${(g.done / g.all.length) * 100}%` }}>
                                <span>{g.done === g.all.length ? <Check size={22} /> : <CategoryIcon name={g.name} size={22} />}</span>
                            </span>
                            <b>{g.name}</b>
                            <small>{g.done}/{g.all.length}</small>
                        </button>
                    ))}
                </div>
            )}

            <form className="pack-add" onSubmit={add}>
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder="新增要帶的東西" aria-label="物品名稱" maxLength={60} />
                <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="分類">
                    {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
                <button className="btn primary" aria-label="加入"><Plus size={20} /></button>
            </form>

            {items.length === 0 ? (
                <div className="empty slim">
                    <Cat size={130} pose="suitcase" />
                    <h2>{shared ? "還沒有共用的東西" : "行李清單是空的"}</h2>
                    <p>{shared ? "雨傘、轉接頭這類一起帶的東西放這裡，誰收好了就勾起來。" : "從模板或之前的旅程帶入，再刪改成這趟要的。"}</p>
                    <button type="button" className="btn primary" onClick={() => setImporting(true)}><ListPlus size={18} />帶入清單</button>
                </div>
            ) : (
                <label className="switch">
                    <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
                    <span>只看還沒收的</span>
                </label>
            )}

            {shown.map((g) => (
                <section key={g.name} className="pack-group">
                    <h2><CategoryIcon name={g.name} />{g.name}<span>{g.done}/{g.all.length}</span></h2>
                    <ul>
                        {g.rows.map((i) => (
                            <li key={i.id} className={i.checked ? "done" : undefined}>
                                <label>
                                    <input type="checkbox" checked={i.checked} onChange={(e) => setChecked([i.id], e.target.checked)} />
                                    <span>{i.text}</span>
                                </label>
                                <button type="button" className="icon-btn" aria-label={`刪除 ${i.text}`}
                                    onClick={() => clear([i], `已刪除「${i.text}」`)}><X size={18} /></button>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
            {items.length > 0 && shown.length === 0 && <p className="all-done">{filter ?? "行李"}都收好了。</p>}

            {items.length > 0 && (
                <div className="pack-actions">
                    <button type="button" className="btn" onClick={() => setImporting(true)}><ListPlus size={18} />帶入清單</button>
                    {packed.length > 0 && <button type="button" className="btn" onClick={uncheckAll}>全部取消勾選</button>}
                    <button type="button" className="btn danger" onClick={() => clear(items, shared ? "已清空共用清單" : "已清空行李清單")}>清空</button>
                </div>
            )}
            {importing && <ImportSheet trip={trip} data={data} shared={shared} onClose={() => setImporting(false)} />}
        </>
    );
}

function ImportSheet({ trip, data, shared, onClose }) {
    const others = data.trips
        .filter((t) => t.id !== trip.id)
        .sort((a, b) => b.startDate.localeCompare(a.startDate))
        .map((t) => ({ id: t.id, name: t.title, items: data.items.filter((i) => i.tripId === t.id) }))
        .filter((t) => t.items.length > 0);

    const pick = (source) => {
        const n = addItems(trip.id, source.items, shared);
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
