import { useState } from "react";

interface PDFViewerProps {
  submissionId: string;
  fileName: string;
  token?: string;
}

export const PDFViewer: React.FC<PDFViewerProps> = ({
  submissionId,
  fileName,
}) => {
  const [loadError, setLoadError] = useState(false);
  const fileUrl = `http://127.0.0.1:8000/submissions/${submissionId}/file`;

  const isPdf = fileName.toLowerCase().endsWith(".pdf");

  return (
    <div className="flex flex-col h-full bg-gray-100 rounded-xl border overflow-hidden shadow-inner">
      <div className="bg-white border-b px-4 py-2 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-gray-700 truncate max-w-xs">{fileName}</span>
          <span className="text-gray-400">· Document Viewer</span>
        </div>
        <a
          href={fileUrl}
          target="_blank"
          rel="noreferrer"
          className="text-blue-600 hover:underline flex items-center gap-1 font-medium"
        >
          Open in new tab ↗
        </a>
      </div>

      <div className="flex-1 w-full relative bg-gray-50 flex items-center justify-center">
        {isPdf && !loadError ? (
          <iframe
            src={`${fileUrl}#toolbar=1`}
            title={fileName}
            className="w-full h-full border-0"
            onError={() => setLoadError(true)}
          />
        ) : (
          <div className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mx-auto text-xl font-bold">
              📄
            </div>
            <p className="font-medium text-gray-700">{fileName}</p>
            <p className="text-xs text-gray-500 max-w-sm">
              DOCX or native document preview. Click below to download or view with system handler.
            </p>
            <a
              href={fileUrl}
              download={fileName}
              className="inline-block px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700"
            >
              Download Document
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
