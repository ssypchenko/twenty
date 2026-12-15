import { type I18n } from '@lingui/core';
import { Img } from 'react-email';

const logoStyle = {
  marginBottom: '40px',
};

type LogoProps = {
  i18n: I18n;
  baseUrl: string;
};

export const Logo = ({ i18n, baseUrl }: LogoProps) => {
  const serverUrl = URL.parse(baseUrl);

  if (
    !serverUrl ||
    (serverUrl.protocol !== 'https:' && serverUrl.protocol !== 'http:')
  ) {
    return null;
  }

  const logoUrl = new URL(
    '/images/branding/permavent-logo.png',
    serverUrl.origin,
  );

  return (
    <Img
      src={logoUrl.href}
      alt={i18n._('Permavent logo')}
      width="200"
      height="39"
      style={logoStyle}
    />
  );
};
