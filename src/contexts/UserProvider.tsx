import { createContext, useContext } from "react";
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
  const [user, setUser] = useStorageState<User>(
    { ...defaultUser, name: displayName || null, createdAt: new Date() },
    `user:${uid}`,
  );
  const { status, ready, syncNow } = useCloudSync(uid, user, setUser);

  if (!ready) return <Loading />;

  return (
    <CloudContext.Provider value={{ status, syncNow }}>
      <UserContext.Provider value={{ user, setUser }}>{children}</UserContext.Provider>
    </CloudContext.Provider>
  );
};
