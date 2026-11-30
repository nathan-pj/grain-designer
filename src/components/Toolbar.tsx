import { Grid2X2, Image, PanelLeft } from 'lucide-react';
type Props = {size:number;setSize:(n:number)=>void;section:string;count:number;saveStatus:string;projectName?:string;folderName?:string;projectsVisible?:boolean;toggleProjects?:()=>void};
export default function Toolbar(p: Props) {
  if(p.section!=='images')return null;
  return <header className="gallery-toolbar project-workbar">
    <div className="project-workbar-title"><button className="project-sidebar-toggle" aria-label={p.projectsVisible?'Hide projects':'Show projects'} aria-expanded={p.projectsVisible} onClick={p.toggleProjects} title="Projects"><PanelLeft size={18}/></button><div><span className="project-breadcrumb">{p.folderName}</span><span className="section-title" title={p.projectName}>{p.projectName || 'All images'}</span></div><span className="toolbar-subtitle">{p.count} {p.count===1?'image':'images'}{p.saveStatus!=='Saved'?` · ${p.saveStatus}`:''}</span></div>
    <div className="thumbnail-control"><Grid2X2 size={14}/><input aria-label="Thumbnail size" title="Thumbnail size" type="range" min="150" max="520" step="10" value={p.size} onChange={e=>p.setSize(Number(e.target.value))}/><Image size={17}/></div>
  </header>;
}
