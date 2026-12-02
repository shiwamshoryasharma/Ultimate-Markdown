/** Light-weight file classification (no parser imports), safe to use from the landing page and workspace bundles. */
export type LocalFormat = 'pdf' | 'txt' | 'xlsx' | 'doc'
export type ConvertFormat = LocalFormat | 'docx' | 'html'
/** File extensions the app can convert to Markdown. */
export const LOCAL_EXTENSIONS: Record<string, ConvertFormat> = { pdf: 'pdf', txt: 'txt', text: 'txt', xlsx: 'xlsx', xlsm: 'xlsx', doc: 'doc', docx: 'docx', html: 'html', htm: 'html' }
/** The converter a file belongs to, judged by its extension. */
export const formatOf = (file: File): ConvertFormat | undefined => LOCAL_EXTENSIONS[file.name.split('.').pop()?.toLowerCase() ?? '']
/** Documents that need converting before they can be edited (.txt and Markdown already open in the editor as they are). */
export const needsConversion = (file: File) => { const format = formatOf(file); return !!format && format !== 'txt' }
