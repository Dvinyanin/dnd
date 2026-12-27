import { useRef, useState, type ChangeEvent } from 'react';
import type { SheetMap, TreeNode } from '@dnd/shared';
import type { SendAction } from '../party/party-connection.ts';
import { calibrate, type CellSelection } from './grid.ts';
import { MapPanel } from './MapPanel.tsx';
import { MapView } from './MapView.tsx';
import styles from './SheetView.module.css';
import { imageTypes, uploadImage, type UploadError } from './upload-image.ts';
import { useMapDraft } from './use-map-draft.ts';

type SheetViewProps = {
  partyId: string;
  sheet: TreeNode;
  onAction: SendAction;
};

const errorTexts: Record<UploadError, string> = {
  'too-large': 'Картинка больше 20 МБ. Уменьшите её или сохраните в WebP.',
  unsupported: 'Не получилось открыть файл. Подходят PNG, JPEG и WebP.',
  'storage-full': 'На сервере закончилось место для картинок.',
  'too-often': 'Слишком много загрузок подряд. Попробуйте позже.',
  failed: 'Не удалось загрузить картинку. Проверьте связь и попробуйте снова.',
};

export function SheetView({ partyId, sheet, onAction }: SheetViewProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<UploadError | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const chooseFile = () => fileInput.current?.click();

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    setError(null);
    const result = await uploadImage(partyId, file);
    setUploading(false);
    if (!result.ok) return setError(result.error);
    onAction({ type: 'map.setImage', id: sheet.id, image: result.image });
    setPanelOpen(true);
  };

  return (
    <div className={styles.sheet}>
      <header className={styles.header}>
        <h2>{sheet.name}</h2>
        {uploading && <span role="status">Загрузка картинки…</span>}
        {sheet.map && (
          <button
            aria-expanded={panelOpen}
            onClick={() => setPanelOpen(!panelOpen)}
          >
            Настройки карты
          </button>
        )}
      </header>
      {error && (
        <p className={styles.error} role="alert">
          {errorTexts[error]}
        </p>
      )}
      <input
        ref={fileInput}
        type="file"
        hidden
        accept={imageTypes.join(',')}
        onChange={handleFile}
      />
      {sheet.map ? (
        <MapWorkspace
          sheetId={sheet.id}
          map={sheet.map}
          panelOpen={panelOpen}
          onAction={onAction}
          onReplace={chooseFile}
        />
      ) : (
        <div className={styles.empty}>
          <p>На этом листе ещё нет карты.</p>
          <button disabled={uploading} onClick={chooseFile}>
            Загрузить картинку
          </button>
        </div>
      )}
    </div>
  );
}

type MapWorkspaceProps = {
  sheetId: string;
  map: SheetMap;
  panelOpen: boolean;
  onAction: SendAction;
  onReplace: () => void;
};

function MapWorkspace({
  sheetId,
  map: savedMap,
  panelOpen,
  onAction,
  onReplace,
}: MapWorkspaceProps) {
  const [selectingCells, setSelectingCells] = useState(false);
  const [cellCount, setCellCount] = useState(1);
  const { map, change } = useMapDraft(savedMap, (changes, onSettled) => {
    onAction({ type: 'map.configure', id: sheetId, ...changes }, onSettled);
  });

  const handleSelectCells = (selection: CellSelection) => {
    setSelectingCells(false);
    change(calibrate(selection, cellCount, map.grid.cellFeet));
  };

  const handleRemove = () => {
    if (confirm('Убрать карту с листа вместе с настройками сетки?')) {
      onAction({ type: 'map.remove', id: sheetId });
    }
  };

  return (
    <div className={styles.workspace}>
      <MapView
        map={map}
        selectingCells={panelOpen && selectingCells}
        onSelectCells={handleSelectCells}
      />
      {panelOpen && (
        <MapPanel
          map={map}
          selectingCells={selectingCells}
          cellCount={cellCount}
          onChange={change}
          onCellCountChange={setCellCount}
          onToggleSelecting={() => setSelectingCells(!selectingCells)}
          onReplace={onReplace}
          onRemove={handleRemove}
        />
      )}
    </div>
  );
}
