export function canDeleteTempleRecord(selectedRecord, recordId) {
  return Boolean(
    selectedRecord &&
    typeof selectedRecord.id === "string" &&
    selectedRecord.id === recordId &&
    typeof recordId === "string" &&
    recordId.trim().length > 0,
  );
}
