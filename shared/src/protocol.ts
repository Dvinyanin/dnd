export type ServerToClientEvents = {
  presence: (connectedCount: number) => void;
};

export type ClientToServerEvents = Record<string, never>;
