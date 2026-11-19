// Tipos de datos compartidos entre la API, el store y los componentes

// Entrada del árbol del vault (/files/tree)
export interface TreeItem {
  type: 'folder' | 'file' | 'other';
  path: string;
  name: string;
}

// Elemento de la papelera (/files/trash)
export interface TrashItem {
  id: string; // deletion event ID
  path: string; // ruta original en el vault
  name: string;
  deletedAt: number;
}

export interface SearchMatch {
  line: number;
  text: string;
  start: number;
  length: number;
}

export interface SearchResult {
  path: string;
  name: string;
  nameMatch: boolean;
  total: number;
  matches: SearchMatch[];
}
