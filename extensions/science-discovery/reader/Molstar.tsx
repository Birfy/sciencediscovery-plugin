/** Loaded only for explicit offline inspection in the desktop reader. */
import {createRoot} from "react-dom/client";
import StructureViewer from "./views/StructureViewer";
import type {StructureFormat} from "./molecular";

export function mount(target: HTMLElement, file: {content:string, name:string, format:StructureFormat}, close:()=>void) {
  const root=createRoot(target);
  root.render(<StructureViewer {...file} expanded onExpand={expanded=>{if(!expanded) close()}}/>);
  return ()=>root.unmount();
}
