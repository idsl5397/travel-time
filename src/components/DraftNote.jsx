/** 帶回草稿時的說明。editing 代表是在改既有的資料 */
export default function DraftNote({ editing = false, onReset }) {
    return (
        <div className="draft-note" role="status">
            <p>{editing ? "這是上次改到一半、還沒儲存的內容。" : "已帶回上次沒填完的內容。"}</p>
            <button type="button" className="btn" onClick={onReset}>{editing ? "改回原本的" : "清空"}</button>
        </div>
    );
}
