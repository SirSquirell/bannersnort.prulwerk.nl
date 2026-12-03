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

        public override void OnGameEnd(Game game)
        {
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
