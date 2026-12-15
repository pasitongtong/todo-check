import { useCallback, useContext, useEffect, useRef, useState } from "react";
import Peer, { DataConnection } from "peerjs";
import type { User } from "../types/user";
import type { OtherDataSyncOption, SyncMode, SyncStatus } from "../types/sync";
import {
  compressSyncData,
  decompressSyncData,
  extractOtherData,
  mergeSyncData,
  prepareSyncData,
} from "../utils/syncUtils";
import { saveProfilePictureInDB, showToast } from "../utils";
import { UserContext } from "../contexts/UserContext";
import toast from "react-hot-toast";
import { TaskContext } from "../contexts/TaskContext";
import { DEVICE_SETTINGS } from "../utils/cloudSync";

// status messages for sync steps
const STATUS: Record<string, SyncStatus> = {
  startingPeer: { message: "연결 준비 중...", severity: "info" },
  waitingForDevice: { message: "다른 기기의 연결을 기다리는 중...", severity: "info" },
  deviceConnected: { message: "기기가 연결됐어요. 데이터를 주고받는 중...", severity: "info" },
  receivedData: { message: "데이터를 받았어요. 합치는 중...", severity: "info" },
  connectingToHost: { message: "상대 기기에 연결하는 중...", severity: "info" },
  connectedSending: { message: "연결됐어요. 내 데이터를 보내는 중...", severity: "info" },
  syncSuccess: { message: "데이터를 동기화했어요!", severity: "success" },
  connectionClosed: { message: "연결이 끊겼어요.", severity: "warning" },
  connectionError: { message: "연결 오류가 생겼어요.", severity: "error" },
  peerError: { message: "P2P 연결 오류가 생겼어요.", severity: "error" },
  decompressError: { message: "받은 데이터를 풀지 못했어요", severity: "error" },
  syncError: { message: "데이터를 동기화하지 못했어요", severity: "error" },
};

function mergeUserData(
  prevUser: User,
  mergedData: ReturnType<typeof mergeSyncData>,
  syncOption: OtherDataSyncOption | "other_device",
): User {
  const updatedUser: User = {
    ...prevUser,
    tasks: mergedData.tasks,
    deletedTasks: mergedData.deletedTasks,
    categories: mergedData.categories,
    deletedCategories: mergedData.deletedCategories,
    favoriteCategories: mergedData.favoriteCategories,
  };

  const otherData = mergedData.otherData;

  if (syncOption === "other_device" && otherData) {
    const profilePicture = otherData.profilePicture;
    const profilePictureData = (otherData as { profilePictureData?: string }).profilePictureData;
    // handle saving or deleting profile picture based on new data
    if (
      typeof profilePicture === "string" &&
      profilePicture.startsWith("LOCAL_FILE") &&
      typeof profilePictureData === "string"
    ) {
      saveProfilePictureInDB(profilePictureData).then(() => {});
      updatedUser.profilePicture = profilePicture;
    } else {
      // if previous was LOCAL_FILE and new is not delete from IndexedDB
      if (prevUser.profilePicture && prevUser.profilePicture.startsWith("LOCAL_FILE")) {
        import("../utils/profilePictureStorage").then(({ deleteProfilePictureFromDB }) => {
          deleteProfilePictureFromDB();
        });
      }
      updatedUser.profilePicture = profilePicture ?? null;
    }
    // merge remaining otherData fields
    Object.entries(otherData).forEach(([key, value]) => {
      if (
        key !== "tasks" &&
        key !== "deletedTasks" &&
        key !== "categories" &&
        key !== "deletedCategories" &&
        key !== "favoriteCategories" &&
        key !== "profilePicture" &&
        key !== "profilePictureData"
      ) {
        if (key === "settings" && value && typeof value === "object") {
          // never take the other device's own-device settings (badge, voice) or empty values
          const incoming = Object.fromEntries(
            Object.entries(value).filter(
              ([k, v]) =>
                v !== null &&
                v !== undefined &&
                !(DEVICE_SETTINGS as readonly string[]).includes(k),
            ),
          );
          updatedUser.settings = {
            ...updatedUser.settings,
            ...incoming,
          };
        } else {
          // @ts-expect-error: dynamic assignment of partial user fields from mergedData.otherData
          updatedUser[key] = value;
        }
      }
    });
  }
  return updatedUser;
}

/**
 * Main hook that handles sync via PeerJS
 */
export function usePeerSync() {
  const { user, setUser } = useContext(UserContext);
  const { updateCategory } = useContext(TaskContext);
  const [mode, setMode] = useState<SyncMode | null>(null);
  const [hostPeerId, setHostPeerId] = useState<string>("");
  const [peer, setPeer] = useState<Peer | null>(null);
  const [conn, setConn] = useState<DataConnection | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ message: "", severity: "info" });

  const [otherDataSyncOption, setOtherDataSyncOption] =
    useState<OtherDataSyncOption>("this_device");
  const otherDataSyncOptionRef = useRef(otherDataSyncOption);

  const [otherDataSource, setOtherDataSource] = useState<OtherDataSyncOption | null>(null);

  useEffect(() => {
    otherDataSyncOptionRef.current = otherDataSyncOption;
  }, [otherDataSyncOption]);

  const setStatus = useCallback((message: string, severity: SyncStatus["severity"] = "info") => {
    setSyncStatus({ message, severity });
  }, []);

  // reset all sync related state
  const resetAll = useCallback(() => {
    if (conn) conn.close();
    if (peer) peer.destroy();
    setConn(null);
    setPeer(null);
    setHostPeerId("");
    setStatus("", "info");
    setMode(null);
    setOtherDataSyncOption("this_device");
    setOtherDataSource(null);
    toast.dismiss();
  }, [conn, peer, setStatus]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => resetAll(), []);

  // shared handler for incoming data
  const handleIncomingData = useCallback(
    async (
      rawData: string,
      syncOption: OtherDataSyncOption | "other_device",
      sendBack?: (data: string) => void,
    ) => {
      try {
        const receivedData = decompressSyncData(rawData);
        if (!receivedData) throw new Error(STATUS.decompressError.message);
        setStatus(STATUS.receivedData.message, STATUS.receivedData.severity);
        const compressedDataForMerge = compressSyncData(receivedData);
        let localOtherData: Partial<User> | undefined = undefined;
        if (syncOption === "this_device") {
          localOtherData = await extractOtherData(user);
        } else if (syncOption === "other_device" && receivedData.otherData) {
          localOtherData = receivedData.otherData;
        }
        const mergedData = mergeSyncData(
          user.tasks,
          user.deletedTasks,
          user.categories,
          user.deletedCategories,
          user.favoriteCategories,
          compressedDataForMerge,
          syncOption,
          localOtherData,
        );
        setUser((prevUser) => mergeUserData(prevUser, mergedData, syncOption));
        mergedData.categories.forEach((cat) => {
          updateCategory({
            id: cat.id,
            name: cat.name,
            emoji: cat.emoji,
            color: cat.color,
            lastSave: cat.lastSave,
          });
        });

        if (sendBack) {
          const mergedSyncData = {
            ...prepareSyncData(
              mergedData.tasks,
              mergedData.deletedTasks,
              mergedData.categories,
              mergedData.deletedCategories,
              mergedData.favoriteCategories,
              syncOption === "this_device" ? mergedData.otherData : undefined,
            ),
            otherDataSource: syncOption,
          };
          sendBack(compressSyncData(mergedSyncData));
          setOtherDataSource(syncOption);
        } else if (receivedData.otherDataSource) {
          setOtherDataSource(receivedData.otherDataSource);
        } else {
          setOtherDataSource(null);
        }
        // clear deleted items after successful sync since they are no longer needed
        setTimeout(() => {
          setUser((prevUser) => ({ ...prevUser, deletedTasks: [], deletedCategories: [] }));
        }, 1000);
        setStatus(STATUS.syncSuccess.message, STATUS.syncSuccess.severity);
        setUser((u) => ({ ...u, lastSyncedAt: new Date() }));
        showToast(STATUS.syncSuccess.message);
      } catch {
        setStatus(STATUS.syncError.message, STATUS.syncError.severity);
        showToast(STATUS.syncError.message, { type: "error" });
      }
    },
    [setStatus, setUser, updateCategory, user],
  );

  // HOST SETUP
  const startHost = useCallback(() => {
    setStatus(STATUS.startingPeer.message, STATUS.startingPeer.severity);
    const p = new Peer();
    setPeer(p);
    p.on("open", (id) => {
      setHostPeerId(id);
      setStatus(STATUS.waitingForDevice.message, STATUS.waitingForDevice.severity);
    });
    p.on("connection", (connection) => {
      setConn(connection);
      setStatus(STATUS.deviceConnected.message, STATUS.deviceConnected.severity);
      connection.on("data", (rawData) => {
        handleIncomingData(rawData as string, otherDataSyncOptionRef.current, (data) => {
          connection.send(data);
        });
      });
      connection.on("close", () => {
        setStatus(STATUS.connectionClosed.message, STATUS.connectionClosed.severity);
        resetAll();
      });
      connection.on("error", () => {
        setStatus(STATUS.connectionError.message, STATUS.connectionError.severity);
      });
    });
    p.on("error", () => {
      setStatus(STATUS.peerError.message, STATUS.peerError.severity);
    });
  }, [setStatus, handleIncomingData, resetAll]);

  // CONNECT TO HOST
  const connectToHost = useCallback(
    (hostId: string) => {
      setStatus(STATUS.startingPeer.message, STATUS.startingPeer.severity);
      const p = new Peer();
      setPeer(p);
      p.on("open", () => {
        setStatus(STATUS.connectingToHost.message, STATUS.connectingToHost.severity);
        const connection = p.connect(hostId);
        connection.on("open", async () => {
          setConn(connection);
          setStatus(STATUS.connectedSending.message, STATUS.connectedSending.severity);
          const otherData = await extractOtherData(user);
          const syncData = prepareSyncData(
            user.tasks,
            user.deletedTasks,
            user.categories,
            user.deletedCategories,
            user.favoriteCategories,
            otherData,
          );
          const compressedData = compressSyncData(syncData);
          connection.send(compressedData);
          connection.on("data", (rawData) => {
            handleIncomingData(rawData as string, "other_device");
          });
          connection.on("close", () => {
            setStatus(STATUS.connectionClosed.message, STATUS.connectionClosed.severity);
            resetAll();
          });
          connection.on("error", () => {
            setStatus(STATUS.connectionError.message, STATUS.connectionError.severity);
          });
        });
        connection.on("error", () => {
          setStatus(STATUS.connectionError.message, STATUS.connectionError.severity);
        });
      });
      p.on("error", () => {
        setStatus(STATUS.peerError.message, STATUS.peerError.severity);
      });
    },
    [setStatus, user, handleIncomingData, resetAll],
  );

  return {
    mode,
    setMode,
    hostPeerId,
    syncStatus,
    setStatus,
    startHost,
    connectToHost,
    otherDataSyncOption,
    setOtherDataSyncOption,
    otherDataSource,
    resetAll,
  };
}
