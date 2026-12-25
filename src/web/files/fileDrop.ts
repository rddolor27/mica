type DropPlace = {
  button: HTMLButtonElement;
  addFiles(files: File[]): void;
  showProblem(message: string): void;
};

const places: DropPlace[] = [];

export function followDroppedFiles(place: DropPlace): void {
  if (places.length === 0) startFollowing();
  places.push(place);
}

function startFollowing(): void {
  document.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    const canDrop = findOpenPlace() !== undefined;
    event.dataTransfer.dropEffect = canDrop ? 'copy' : 'none';
    document.body.classList.toggle('takes-files', canDrop);
  });
  document.addEventListener('dragleave', ({ relatedTarget }) => {
    if (relatedTarget === null) document.body.classList.remove('takes-files');
  });
  document.addEventListener('drop', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    document.body.classList.remove('takes-files');
    const place = findOpenPlace();
    if (place) addDropped(place, event.dataTransfer);
  });
  document.addEventListener('paste', (event) => {
    const { target, clipboardData } = event;
    const place = findOpenPlace();
    const isInComposer =
      target instanceof Element && target.closest('.composer')?.contains(place?.button ?? null);
    const files = [...(clipboardData?.files ?? [])];
    if (!place || !isInComposer || files.length === 0) return;
    if (clipboardData?.types.includes('text/plain')) return;
    event.preventDefault();
    place.addFiles(files);
  });
}

function findOpenPlace(): DropPlace | undefined {
  return places.find(
    ({ button }) => button.offsetParent !== null && button.closest('[inert]') === null,
  );
}

function addDropped(place: DropPlace, { files, items }: DataTransfer): void {
  const hasFolder = [...items].some((item) => item.webkitGetAsEntry()?.isDirectory);
  if (hasFolder) place.showProblem('A folder cannot be attached. Open it, and drop the files in it.');
  else place.addFiles([...files]);
}
