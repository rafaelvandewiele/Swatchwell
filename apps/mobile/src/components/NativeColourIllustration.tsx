import {Component,useId,useMemo,type ReactNode} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {SvgXml} from 'react-native-svg';
import type {NativeColourPreview,NativeColourRole,NativeColourStage} from '../lib/native-colour-preview';
import {renderNativeCombinationSvg,renderNativeGarmentSvg} from '../lib/native-garment-svg';

interface NativeColourIllustrationProps {
  preview:NativeColourPreview;
  step:NativeColourStage;
}

const roleLabels:Record<NativeColourRole,string>={upper:'Upper layer',shirt:'Shirt',trousers:'Trousers'};
const completeHeight=400;
const completeWidth=completeHeight*240/635;

function IllustrationUnavailable(){
  return <Text accessibilityLiveRegion="polite" style={styles.message}>
    Illustration unavailable. Your selected colours are shown below.
  </Text>;
}

class IllustrationBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};

  static getDerivedStateFromError(){return {failed:true};}

  render(){return this.state.failed?<IllustrationUnavailable/>:this.props.children;}
}

export default function NativeColourIllustration({preview,step}:NativeColourIllustrationProps){
  const instanceId=useId();
  const namespace='native-colour-'+instanceId.replace(/[^A-Za-z0-9_-]/g,'_').slice(0,72);
  // Retained choices from later stages must never turn an earlier step into a full outfit.
  const complete=step===4?preview.complete:null;
  const role=step>0&&step<4?preview.currentRole:null;
  const colour=role?preview.currentColour:null;
  const hasArtwork=Boolean(complete||(role&&colour));
  const identity=JSON.stringify([step,role,colour,complete]);
  const xml=useMemo(()=>{
    try {
      if(complete)return renderNativeCombinationSvg(complete,namespace);
      if(role&&colour)return renderNativeGarmentSvg(role,colour.hex,namespace);
    } catch {
      // Rendering is optional: keep the current palette readable after invalid artwork input.
    }
    return null;
  },[complete,role,colour,namespace]);

  if(!hasArtwork){
    const instruction=step===0
      ?'Choose your starting piece, then select a colour to see its illustration.'
      :step===4
        ?'Review the selected colours to complete an approved combination.'
        :role
          ?'Select a colour to preview the '+roleLabels[role].toLowerCase()+'.'
          :'Choose your starting piece to preview a colour.';
    return <Text style={styles.message}>{instruction}</Text>;
  }

  return <View style={styles.content} accessible={false}>
    <Text style={styles.caption}>{complete?'Complete combination preview':roleLabels[role!]+' preview'}</Text>
    <IllustrationBoundary key={identity}>
      {xml?<SvgXml
        xml={xml}
        width={complete?completeWidth:220}
        height={complete?completeHeight:220}
        preserveAspectRatio="xMidYMid meet"
        style={styles.artwork}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        fallback={<IllustrationUnavailable/>}
      />:<IllustrationUnavailable/>}
    </IllustrationBoundary>
  </View>;
}

const styles=StyleSheet.create({
  content:{gap:10},
  artwork:{alignSelf:'center',maxWidth:'100%'},
  caption:{fontSize:13,lineHeight:20,fontWeight:'600',color:'#243247',textAlign:'center'},
  message:{fontSize:14,lineHeight:21,color:'#696B64',textAlign:'center'},
});
