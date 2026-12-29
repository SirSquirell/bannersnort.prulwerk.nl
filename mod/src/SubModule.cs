using System;
using TaleWorlds.CampaignSystem;
using TaleWorlds.Core;
using TaleWorlds.MountAndBlade;

namespace BannerSnort
{
    /// <summary>
    /// Ingang van de mod. Hangt alleen een campaign behavior aan een singleplayer-campagne.
    /// Geen Harmony, geen savedata: de mod kan zonder gevolgen voor een save weer uit.
    /// </summary>
    public class SubModule : MBSubModuleBase
    {
        // De enige versie in de code: gaat mee in elke upload (`mod`) en in de User-Agent.
        // Bij ophogen ook <Version> in SubModule.xml (voorvoegsel a, b of v, zie docs/plan.md "Versies")
        // en in BannerSnort.csproj (zonder voorvoegsel en zonder -alpha) aanpassen.
        internal const string ModVersion = "0.10.0-alpha";

        protected override void OnGameStart(Game game, IGameStarter gameStarterObject)
        {
            base.OnGameStart(game, gameStarterObject);
            try
            {
                if (game.GameType is Campaign && gameStarterObject is CampaignGameStarter starter)
                {
                    starter.AddBehavior(new TrackerBehavior());
                }
            }
            catch (Exception e)
            {
                Log.Error("OnGameStart", e);
            }
        }

        // Gaat Portrait na een game-update mis (TypeLoadException, MissingMethodException), dan
        // blijft dat hier en staat het portret de rest van deze spelstart uit.
        private static bool _portraitBroken;

        // Alleen een laad- of bindfout na een game-update (type, methode, veld of DLL weg) zet de
        // sneltoets de rest van deze spelstart uit. Andere fouten (bijvoorbeeld invoer die tijdens
        // een laadscherm nog niet klaar is) worden één keer gelogd; de sneltoets blijft aan.
        // Fouten bij het uploaden zelf vangt TrackerBehavior al af.
        private static bool _hotkeyBroken;

        protected override void OnApplicationTick(float dt)
        {
            base.OnApplicationTick(dt);
            if (!_hotkeyBroken)
            {
                try
                {
                    TrackerBehavior.HotkeyTick();
                }
                catch (Exception e)
                {
                    if (IsLoadError(e))
                    {
                        _hotkeyBroken = true;
                        Log.Error("hotkey (off until the game restarts)", e);
                    }
                    else
                    {
                        Log.ErrorOnce("hotkey", e);
                    }
                }
            }
            if (_portraitBroken) return;
            try
            {
                Portrait.Tick(dt);
            }
            catch (Exception e)
            {
                _portraitBroken = true;
                Log.Error("portrait (off until the game restarts)", e);
            }
        }

        // MissingMemberException dekt ook MissingMethodException en MissingFieldException.
        private static bool IsLoadError(Exception e)
        {
            return e is TypeLoadException
                || e is MissingMemberException
                || e is System.IO.FileNotFoundException
                || e is System.IO.FileLoadException;
        }

        public override void OnGameEnd(Game game)
        {
            try
            {
                if (!_portraitBroken) Portrait.OnGameEnd();
            }
            catch (Exception e)
            {
                _portraitBroken = true;
                Log.Error("portrait game end", e);
            }
            try
            {
                if (game.GameType is Campaign) TrackerBehavior.FlushOnExit();
            }
            catch (Exception e)
            {
                Log.Error("OnGameEnd", e);
            }
            base.OnGameEnd(game);
        }
    }
}
