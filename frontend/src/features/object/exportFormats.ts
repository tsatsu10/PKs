export type ExportFormat = 'txt' | 'md' | 'html' | 'json' | 'docx' | 'pdf';

/** The formats with their labels, in menu order: the Export menu and the phone's Files & export sheet. */
export const EXPORT_FORMATS: Array<[ExportFormat, string]> = [
  ['md', 'Markdown'], ['html', 'HTML'], ['pdf', 'PDF (print)'], ['docx', 'Word'], ['json', 'JSON'], ['txt', 'Text'],
];
