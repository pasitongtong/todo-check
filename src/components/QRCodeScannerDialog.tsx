import { Dialog, DialogContent } from "@mui/material";
import { CustomDialogTitle } from "./DialogTitle";
import { QrCodeScannerRounded } from "@mui/icons-material";
import { showToast } from "../utils";
import { IScannerProps, Scanner } from "@yudiel/react-qr-scanner";

interface QRCodeScannerDialogProps extends IScannerProps {
  open: boolean;
  onClose: () => void;
  subTitle?: string;
}

export default function QRCodeScannerDialog({
  open,
  onClose,
  subTitle,
  ...scannerProps
}: QRCodeScannerDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth>
      <CustomDialogTitle
        title="QR 코드 스캔"
        subTitle={subTitle || "QR 코드를 스캔해 주세요"}
        icon={<QrCodeScannerRounded />}
        onClose={onClose}
      />
      <DialogContent>
        <Scanner
          sound={false}
          styles={{
            container: {
              borderRadius: "16px",
            },
          }}
          classNames={{
            container: "scanner-container",
            video: "scanner-video",
          }}
          onError={(error) => {
            console.error("QR Scanner Error:", error);
            showToast("QR 코드를 읽지 못했어요. 다시 시도해 주세요.", { type: "error" });
          }}
          {...scannerProps}
        />
      </DialogContent>
    </Dialog>
  );
}
