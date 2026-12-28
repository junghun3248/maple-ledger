const reloadKey = 'maple-module-reload-attempted';
const moduleFailure =
  /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|loading (?:css )?chunk .+ failed|chunkloaderror/i;

// 같은 탭에서는 오류 주소가 바뀌거나 경계가 다시 마운트돼도 한 번만 시도한다.
export function claimModuleReload(error: Error, storage: Pick<Storage, 'getItem' | 'setItem'>) {
  if (!moduleFailure.test(error.name + ' ' + error.message) || storage.getItem(reloadKey) !== null)
    return false;
  storage.setItem(reloadKey, '1');
  return storage.getItem(reloadKey) === '1';
}
