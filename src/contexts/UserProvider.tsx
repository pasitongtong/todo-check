import { createContext, useCallback, useContext, useMemo } from "react";
import { normalizeUser } from "../utils/normalizeUser";
import { defaultUser } from "../constants/defaultUser";
import { useStorageState } from "../hooks/useStorageState";
import { useCloudSync, type CloudStatus } from "../hooks/useCloudSync";
import { User } from "../types/user";
import { UserContext } from "./UserContext";
import { Loading } from "../components/Loading";

interface CloudContextValue {
  status: CloudStatus;
  /** true when everything is saved in the cloud */
  syncNow: () => Promise<boolean>;
}

export const CloudContext = createContext<CloudContextValue>({
  status: "loading",
  syncNow: async () => false,
});

export const useCloud = () => useContext(CloudContext);

/**
 * Holds the signed-in member's data. Each member has its own local copy
 * (localStorage key `user:<id>`) that is kept in sync with the cloud.
 */
export const UserContextProvider = ({
  uid,
  displayName,
  children,
}: {
  uid: string;
  displayName?: string;
  children: React.ReactNode;
}) => {
  const [rawUser, setRawUser] = useStorageState<User>(
    { ...defaultUser, name: displayName || null, createdAt: new Date() },
    `user:${uid}`,
  );
  // every screen gets complete, well-typed data, even from an older or damaged copy
  const user = useMemo(() => normalizeUser(rawUser), [rawUser]);
  const setUser = useCallback<React.Dispatch<React.SetStateAction<User>>>(
    (value) =>
      setRawUser((prev) =>
        normalizeUser(typeof value === "function" ? value(normalizeUser(prev)) : value),
      ),
    [setRawUser],
  );
  const { status, ready, syncNow } = useCloudSync(uid, user, setUser);

  if (!ready) return <Loading />;

  return (
    <CloudContext.Provider value={{ status, syncNow }}>
      <UserContext.Provider value={{ user, setUser }}>{children}</UserContext.Provider>
    </CloudContext.Provider>
  );
};
