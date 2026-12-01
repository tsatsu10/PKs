import Page from '../components/ui/Page';
import QuickCaptureForm from '../features/capture/QuickCaptureForm';

/** /quick: the capture form as a page. Saving opens the new object. Ctrl+Shift+Q opens the dialog instead. */
export default function QuickCapture() {
  return (
    <Page title="Quick capture" width="narrow">
      <QuickCaptureForm variant="page" />
    </Page>
  );
}
