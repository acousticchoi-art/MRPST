import {usePathname} from "next/navigation";
import {englishDisplay} from "@/lib/english-display";
import {Children, cloneElement, isValidElement, useMemo, useState, type ButtonHTMLAttributes, type ReactElement, type ReactNode, type TableHTMLAttributes} from "react";

type AdminButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export function AdminButton({ className = "", type = "button", ...props }: AdminButtonProps) {
  return <button {...props} type={type} className={["admin-button", className].filter(Boolean).join(" ")} />;
}

export function FormField({ label, children, full = false, className = "" }: {label:string;children:ReactNode;full?:boolean;className?:string}) {
  const englishUI=usePathname().startsWith("/en/");
  return <label className={[full ? "full" : "", className].filter(Boolean).join(" ")}>{englishUI?englishDisplay(label):label}{children}</label>;
}

export type SearchSelectOption = { value:string; label:string; keywords?:string };
export function SearchSelect({value,onChange,options,placeholder="선택하세요",searchPlaceholder="검색어를 입력하세요",disabled=false,emptyText="검색 결과가 없습니다.",clearLabel="선택 해제"}:{
  value:string;onChange:(value:string)=>void;options:SearchSelectOption[];placeholder?:string;searchPlaceholder?:string;disabled?:boolean;emptyText?:string;clearLabel?:string;
}) {
  const englishUI=usePathname().startsWith("/en/");
  const show=(value:string)=>englishUI?englishDisplay(value):value;
  const [open,setOpen]=useState(false),[query,setQuery]=useState("");
  const selected=options.find(o=>o.value===value);
  const filtered=useMemo(()=>{const q=query.trim().toLocaleLowerCase();return q?options.filter(o=>(o.label+" "+(o.keywords||"")).toLocaleLowerCase().includes(q)):options;},[options,query]);
  return <div className="admin-search-select">
    <button type="button" className="admin-search-select-trigger" disabled={disabled} aria-expanded={open} onClick={()=>{setOpen(v=>!v);setQuery("");}}>
      <span className={selected?"selected":"placeholder"}>{selected?.label||show(placeholder)}</span><span className="admin-search-select-chevron">⌄</span>
    </button>
    {open&&<div className="admin-search-select-popover">
      <input className="admin-search-select-input" autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder={show(searchPlaceholder)}/>
      {value&&<button type="button" className="admin-search-select-clear" onClick={()=>{onChange("");setOpen(false);}}>{show(clearLabel)}</button>}
      <div className="admin-search-select-results" role="listbox">
        {filtered.length?filtered.map(o=><button type="button" key={o.value} className={o.value===value?"active":""} onClick={()=>{onChange(o.value);setOpen(false);setQuery("");}}>{o.label}</button>):<div className="admin-search-select-empty">{show(emptyText)}</div>}
      </div>
    </div>}
  </div>;
}

/** Shared modal form footer; callers provide their existing module classes and handlers. */
export function AdminFormActions({close,saving,disabled=false,submit,className="",primaryClassName="",cancelLabel="취소",submitLabel="저장",savingLabel="저장 중…"}:{
  close:()=>void;saving:boolean;disabled?:boolean;submit:()=>void;className?:string;primaryClassName?:string;cancelLabel?:string;submitLabel?:string;savingLabel?:string;
}) {
  const englishUI=usePathname().startsWith("/en/");
  const show=(value:string)=>englishUI?englishDisplay(value):value;
  return <div className={["admin-form-actions",className].filter(Boolean).join(" ")}><AdminButton onClick={close}>{englishUI&&cancelLabel==="취소"?"Cancel":show(cancelLabel)}</AdminButton><AdminButton className={primaryClassName} disabled={saving||disabled} onClick={submit}>{show(saving?savingLabel:submitLabel)}</AdminButton></div>;
}

type TableElementProps = {children?: ReactNode; colSpan?: number; rowSpan?: number};

function tableElements(children: ReactNode, tag: string) {
  return Children.toArray(children).filter((child): child is ReactElement<TableElementProps> => isValidElement<TableElementProps>(child) && child.type === tag);
}

export function AdminListTable({children, className, ...props}: TableHTMLAttributes<HTMLTableElement>) {
  const head = tableElements(children, "thead")[0];
  const headerRows = tableElements(head?.props.children, "tr");
  const headings = tableElements(headerRows[0]?.props.children, "th");
  const mobile = headerRows.length === 1 && headings.length > 1
    && headings.every(heading => !heading.props.colSpan && !heading.props.rowSpan);

  return <table {...props} className={[className, mobile && "admin-list-table"].filter(Boolean).join(" ")}>
    {mobile ? Children.map(children, section => {
      if (!isValidElement<TableElementProps>(section) || !["tbody", "tfoot"].some(tag => section.type === tag)) return section;
      return cloneElement(section, {}, Children.map(section.props.children, row => {
        if (!isValidElement<TableElementProps>(row) || row.type !== "tr") return row;
        const cells = tableElements(row.props.children, "td");
        if (cells.length !== headings.length || cells.some(cell => cell.props.colSpan || cell.props.rowSpan)) return row;
        let column = 0;
        return cloneElement(row, {}, Children.map(row.props.children, cell => {
          if (!isValidElement<TableElementProps>(cell) || cell.type !== "td") return cell;
          const label = headings[column++].props.children;
          return cloneElement(cell, {}, label ? <span className="admin-list-mobile-label" aria-hidden="true">{label}</span> : null, cell.props.children);
        }));
      }));
    }) : children}
  </table>;
}
