import { createContext, useContext } from 'react';

// Wat de tabs nodig hebben: de upload van de gekozen campagne, de sessies, notities en acties.
export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);
