// Meta EYI: no Instagram follower section is documented. Never substitute FB FOLLOWERS.
export const metaExport =
  'https://accountscenter.instagram.com/info_and_permissions/dyi'
export function transfer(destination = 'GoogleDrive') {
  const params = new URLSearchParams({
    source: 'external',
    account_type: '1',
    import_service: destination,
    format: 'JSON',
    date_range: 'ALL_TIME',
  })
  return metaExport + '?' + params
}
