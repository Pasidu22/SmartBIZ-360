import { Toast } from '@capacitor/toast';
import { Share } from '@capacitor/share';
import { Dialog } from '@capacitor/dialog';
import { Device } from '@capacitor/device';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Camera, CameraResultType } from '@capacitor/camera';
import * as db from './db';

let isNative = typeof window !== 'undefined' && !!window.Capacitor;

// Optional: Keep async check for detailed info if needed later
const checkPlatform = async () => {
    try {
        if (isNative) {
            const info = await Device.getInfo();
            // detailed info can be stored here if needed
        }
    } catch (e) {
        console.warn('Native check skipped or failed:', e);
    }
};

checkPlatform();

export const showToast = async (text) => {
    if (isNative) {
        await Toast.show({
            text: text,
            duration: 'short',
            position: 'bottom',
        });
    } else {
        // Fallback for desktop/web
        // We could use a custom toast component here if available, 
        // but for now we'll stick to a simple log or silent fail if it's just a toast.
        console.log('Toast:', text);
    }
};

export const showAlert = async (title, message) => {
    if (isNative) {
        await Dialog.alert({
            title: title,
            message: message,
        });
    } else {
        alert(`${title}: ${message}`);
    }
};

export const showConfirm = async (title, message) => {
    if (isNative) {
        const { value } = await Dialog.confirm({
            title: title,
            message: message,
        });
        return value;
    } else {
        return window.confirm(`${title}\n\n${message}`);
    }
};

export const getDeviceId = async () => {
    if (isNative) {
        const id = await Device.getId();
        return id.identifier;
    }
    return 'BROWSER-' + Math.random().toString(36).substr(2, 9);
};

export const selectAndSaveFile = async () => {
    if (isNative) {
        try {
            const image = await Camera.getPhoto({
                quality: 90,
                allowEditing: false,
                resultType: CameraResultType.Uri
            });

            // On mobile, we might just return the path or save it to local storage
            const fileName = `attachment_${Date.now()}.jpg`;
            // Real implementation would copy to Filesystem.Directory.Data
            return { success: true, fileName: image.path || image.webPath };
        } catch (e) {
            console.error('Pick skipped or failed', e);
            return { success: false };
        }
    } else if (window.api) {
        const filePath = await window.api.selectFile();
        if (filePath) {
            return await window.api.saveAttachment(filePath);
        }
    }
    return { success: false, error: 'Not supported on this platform' };
};

export const copyFile = async (data, fileName, mimeType = 'application/pdf') => {
    if (window.api && window.api.copyToClipboard) {
        try {
            let content = data;
            if (data instanceof Blob) {
                content = await blobToBase64(data);
                content = `data:${mimeType};base64,${content}`;
            }
            const result = await window.api.copyToClipboard({ content, fileName });
            if (result.success) {
                await showToast('PDF copied to clipboard');
                return { success: true };
            }
            return { success: false, error: result.error };
        } catch (error) {
            console.error('Electron Copy failed', error);
            return { success: false, error: error.message };
        }
    }
    return { success: false, error: 'Not supported' };
};

export const openFile = async (fileName) => {
    if (isNative) {
        // Implementation for opening native file (e.g. using Browser plugin or internal viewer)
        console.log('Opening native file:', fileName);
    } else if (window.api) {
        window.api.openAttachment(fileName);
    }
};

export const printReceipt = async () => {
    if (isNative) {
        // Most robust generic way to print on mobile without specific thermal drivers
        // is to generate the PDF and use the system share/print dialog.
        await showToast('Generating print preview...');
        return true;
    } else if (window.api && window.api.printSilent) {
        const result = await window.api.printSilent();
        return result?.success || false;
    } else {
        window.print();
        return true; // Browser print doesn't return status easily
    }
};

/**
 * Saves a file to the mobile filesystem and opens the Share sheet.
 * Useful for receipts, reports, and bills.
 */
export const saveAndShareFile = async (data, fileName, mimeType = 'application/pdf') => {
    // 1. PC (Electron) Support
    if (window.api && window.api.saveFile) {
        try {
            let content = data;
            if (data instanceof Blob) {
                // Convert Blob to Base64 string for IPC transfer
                content = await blobToBase64(data);
                content = `data:${mimeType};base64,${content}`;
            }
            const result = await window.api.saveFile({ content, fileName, mimeType });
            if (result.success) {
                await showToast('File saved successfully');
                return { success: true, path: result.path };
            }
            return { success: false, cancelled: result.cancelled };
        } catch (error) {
            console.error('Electron Save failed', error);
            return { success: false, error: error.message };
        }
    }

    // 2. Mobile (Capacitor) Support
    if (isNative) {
        try {
            // Convert Blob/String to Base64 for Filesystem
            let base64Data;
            if (data instanceof Blob) {
                base64Data = await blobToBase64(data);
            } else if (typeof data === 'string' && data.startsWith('data:')) {
                base64Data = data.split(',')[1];
            } else {
                // Assume string/JSON
                base64Data = btoa(data);
            }

            const result = await Filesystem.writeFile({
                path: fileName,
                data: base64Data,
                directory: Directory.Cache, // Use Cache for temporary sharing
            });

            const shareableUri = result.uri;

            await Share.share({
                title: fileName,
                text: `SmartBIZ 360 - ${fileName}`,
                url: shareableUri,
                dialogTitle: 'Save or Print Report',
            });

            return { success: true, path: shareableUri };
        } catch (error) {
            console.error('Save & Share failed', error);
            await showAlert('Export Error', 'Could not save or share the file: ' + error.message);
            return { success: false, error: error.message };
        }
    }

    // 3. Browser Fallback: Download the file
    const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    return { success: true };
};

/**
 * Directly saves an image to the device gallery or documents.
 * Bypasses the share sheet for a faster experience.
 */
export const saveImageToGallery = async (data, fileName) => {
    // 1. PC (Electron) Support
    if (window.api && window.api.saveFile) {
        try {
            let content = data;
            const result = await window.api.saveFile({ content, fileName, mimeType: 'image/jpeg' });
            if (result.success) {
                await showToast('Image saved successfully');
                return { success: true, path: result.path };
            }
            return { success: false, cancelled: result.cancelled };
        } catch (error) {
            console.error('Electron Save failed', error);
            return { success: false, error: error.message };
        }
    }

    // 2. Mobile (Capacitor) Support
    if (isNative) {
        try {
            let base64Data;
            if (typeof data === 'string' && data.startsWith('data:')) {
                base64Data = data.split(',')[1];
            } else {
                base64Data = data;
            }

            // Save to Documents as fallback for Gallery since we don't have a specialized media plugin
            await Filesystem.writeFile({
                path: fileName,
                data: base64Data,
                directory: Directory.Documents,
            });

            await showToast('Saved to Gallery / Documents');
            return { success: true };
        } catch (error) {
            console.error('Mobile save failed', error);
            await showAlert('Save Error', 'Could not save the image: ' + error.message);
            return { success: false, error: error.message };
        }
    }

    // 3. Browser Fallback
    const a = document.createElement('a');
    a.href = data;
    a.download = fileName;
    a.click();
    return { success: true };
};

const blobToBase64 = (blob) => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            const base64String = reader.result.split(',')[1];
            resolve(base64String);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
};

export const backupData = async () => {
    if (window.api) {
        return await window.api.backupData();
    }

    try {
        const exportResult = await db.exportData();
        if (!exportResult.success) throw new Error(exportResult.error);

        if (isNative) {
            const fileName = `SmartBIZ_Backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
            const result = await Filesystem.writeFile({
                path: fileName,
                data: exportResult.data,
                directory: Directory.Documents,
                encoding: Encoding.UTF8,
            });

            await showAlert('Backup Success', `File saved to Documents folder: ${fileName}\n\nYou can now share this file to Google Drive or a Pendrive.`);
            return { success: true, path: result.uri };
        } else {
            // Browser download fallback
            const blob = new Blob([exportResult.data], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `SmartBIZ_Backup_${new Date().toISOString().split('T')[0]}.json`;
            a.click();
            URL.revokeObjectURL(url);
            return { success: true };
        }
    } catch (error) {
        console.error('Backup failed', error);
        await showAlert('Backup Failed', error.message);
        return { success: false, error: error.message };
    }
};

export const restoreData = async () => {
    if (window.api) {
        return await window.api.restoreData();
    }

    return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        input.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return resolve({ success: false, cancelled: true });

            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const result = await db.importData(event.target.result);
                    if (result.success) {
                        await showAlert('Success', `Data restored successfully! ${result.count} records updated.`);
                        resolve({ success: true });
                    } else {
                        throw new Error(result.error);
                    }
                } catch (error) {
                    await showAlert('Restore Failed', error.message);
                    resolve({ success: false, error: error.message });
                }
            };
            reader.readAsText(file);
        };
        input.click();
    });
};
