/** Remove the Markdown extension and any leading timestamp ID. */
export function formatFilenameAsTitle(filename: string): string {
  return filename.replace(/\.md$/i, '').replace(/^\d{12,14}\s*/, '');
}
