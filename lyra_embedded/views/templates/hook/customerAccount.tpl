{**
 * Copyright © Lyra Network.
 * This file is part of Lyra plugin for PrestaShop. See COPYING.md for license details.
 *
 * @author    Lyra Network (https://www.lyra.com/)
 * @copyright Lyra Network
 * @license   https://opensource.org/licenses/afl-3.0.php Academic Free License (AFL 3.0)
 *}

{if !empty($lyra_hummingbird_theme)}
  <a class="account-menu__link" id="lyra-wallet-link" href="{$front_controller|escape:'html':'UTF-8'}">
    <i class="account-menu__icon material-icons" aria-hidden="true">&#xE8A1;</i>
    {l s='My payment means' mod='lyra_embedded'}
  </a>
{else}
  <a class="col-lg-4 col-md-6 col-sm-6 col-xs-12" id="lyra-wallet-link" href="{$front_controller|escape:'html':'UTF-8'}">
    <span class="link-item">
        <i class="material-icons">account_box</i> {l s='My payment means' mod='lyra_embedded'}
    </span>
  </a>
{/if}