import { useRef, useState, type ChangeEvent } from 'react';
import type { SheetMap, TreeNode } from '@dnd/shared';
import { useParty } from '../party/party-context.ts';
import { calibrate, type CellSelection } from './grid.ts';
import { MapPanel } from './MapPanel.tsx';
import { MapView } from './MapView.tsx';
import styles from './SheetView.module.css';
import {
  imageTypes,
  uploadErrorTexts,
  uploadImage,
  type UploadError,
} from './upload-image.ts';
import { useMapDraft } from './use-map-draft.ts';

type SheetViewProps = {
  sheet: TreeNode;
  panelOpen: boolean;
  onOpenPanel: () => void;
};

export function SheetView({ sheet, panelOpen, onOpenPanel }: SheetViewProps) {
  const { partyId, isMaster, act } = useParty();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<UploadError | null>(null);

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
    act({ type: 'map.setImage', id: sheet.id, image: result.image });
    onOpenPanel();
  };

  return (
    <div className={styles.sheet}>
      {uploading && (
        <p className={styles.status} role="status">
          Загрузка картинки…
        </p>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {uploadErrorTexts[error]}
        </p>
      )}
      <input
        ref={fileInput}
        type="file"
        hidden
        accept={imageTypes.join(',')}
        aria-label="Файл карты"
        onChange={handleFile}
      />
      {sheet.map ? (
        <MapWorkspace
          sheet={sheet}
          map={sheet.map}
          panelOpen={panelOpen}
          onReplace={chooseFile}
        />
      ) : (
        <div className={styles.empty}>
          <p>На этом листе ещё нет карты.</p>
          {isMaster && (
            <>
              <button
                data-variant="primary"
                disabled={uploading}
                onClick={chooseFile}
              >
                Загрузить картинку
              </button>
              <p>Или попросите агента нарисовать схему: панель «Агент».</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

type MapWorkspaceProps = {
  sheet: TreeNode;
  map: SheetMap;
  panelOpen: boolean;
  onReplace: () => void;
};

function MapWorkspace({
  sheet,
  map: savedMap,
  panelOpen,
  onReplace,
}: MapWorkspaceProps) {
  const { act } = useParty();
  const [selectingCells, setSelectingCells] = useState(false);
  const [cellCount, setCellCount] = useState(1);
  const { map, change } = useMapDraft(savedMap, (changes, onSettled) => {
    act({ type: 'map.configure', id: sheet.id, ...changes }, onSettled);
  });

  const handleSelectCells = (selection: CellSelection) => {
    setSelectingCells(false);
    change(calibrate(selection, cellCount, map.grid.cellFeet));
  };

  const handleRemove = () => {
    if (confirm('Убрать карту с листа вместе с настройками сетки?')) {
      act({ type: 'map.remove', id: sheet.id });
    }
  };

  return (
    <div className={styles.workspace}>
      <MapView
        sheet={sheet}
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
